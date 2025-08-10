package com.example.excelmongo.controller;

import org.bson.Document;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class RecordsController {
  private final MongoTemplate mongoTemplate;

  @Autowired
  public RecordsController(MongoTemplate mongoTemplate) {
    this.mongoTemplate = mongoTemplate;
  }

  @GetMapping("/records")
  public Map<String, Object> list(
      @RequestParam(value = "q", required = false) String q,
      @RequestParam(value = "page", defaultValue = "1") int page,
      @RequestParam(value = "limit", defaultValue = "20") int limit,
      @RequestParam(value = "collection", required = false) String collection
  ) {
    page = Math.max(page, 1);
    limit = Math.max(Math.min(limit, 200), 1);
    List<Map<String, Object>> items = new ArrayList<>();
    long total = 0;

    if (collection != null && !collection.isBlank()) {
      Query query = new Query();
      if (q != null && !q.isBlank()) {
        // naive string match across entire document by using regex on toString of Document fields is not supported directly.
        // For now, try to match against common fields
        Criteria or = new Criteria().orOperator(
            Criteria.where("id").regex(q, "i"),
            Criteria.where("code").regex(q, "i"),
            Criteria.where("name").regex(q, "i")
        );
        query.addCriteria(or);
      }
      total = mongoTemplate.getCollection(collection).countDocuments(query.getQueryObject());
      query.with(PageRequest.of(page - 1, limit));
      List<Document> docs = mongoTemplate.find(query, Document.class, collection);
      for (Document d : docs) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("_id", String.valueOf(d.getObjectId("_id")));
        row.put("dataset", collection);
        row.put("sheet", collection);
        row.put("uniqueKeyValue", d.get("id"));
        // copy entire document as data
        Map<String, Object> data = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : d.entrySet()) {
          if ("_id".equals(e.getKey())) continue;
          data.put(e.getKey(), e.getValue());
        }
        row.put("data", data);
        items.add(row);
      }
    } else {
      // merge from all ingest_* collections (coarse pagination)
      List<String> colls = mongoTemplate.getDb().listCollectionNames()
          .into(new ArrayList<>())
          .stream().filter(n -> n.startsWith("ingest_")).sorted().collect(Collectors.toList());
      int offset = (page - 1) * limit;
      int remaining = limit;
      for (String coll : colls) {
        long count = mongoTemplate.getCollection(coll).countDocuments();
        total += count;
      }
      int skipped = 0;
      for (String coll : colls) {
        if (remaining <= 0) break;
        long count = mongoTemplate.getCollection(coll).countDocuments();
        if (offset >= skipped + count) { skipped += count; continue; }
        int localSkip = (int) Math.max(0, offset - skipped);
        Query query = new Query().skip(localSkip).limit(remaining);
        List<Document> docs = mongoTemplate.find(query, Document.class, coll);
        for (Document d : docs) {
          if (remaining <= 0) break;
          Map<String, Object> row = new LinkedHashMap<>();
          row.put("_id", String.valueOf(d.getObjectId("_id")));
          row.put("dataset", coll);
          row.put("sheet", coll);
          row.put("uniqueKeyValue", d.get("id"));
          Map<String, Object> data = new LinkedHashMap<>();
          for (Map.Entry<String, Object> e : d.entrySet()) {
            if ("_id".equals(e.getKey())) continue;
            data.put(e.getKey(), e.getValue());
          }
          row.put("data", data);
          items.add(row);
          remaining--;
        }
        skipped += count;
      }
    }

    Map<String, Object> resp = new LinkedHashMap<>();
    resp.put("items", items);
    resp.put("total", total);
    resp.put("page", page);
    resp.put("pages", (int) Math.ceil(total / (double) limit));
    return resp;
  }

  @DeleteMapping("/records/{id}")
  public ResponseEntity<?> delete(@PathVariable("id") String id, @RequestParam("collection") String collection) {
    if (collection == null || collection.isBlank()) return ResponseEntity.badRequest().body(Map.of("message", "collection is required"));
    var res = mongoTemplate.remove(new Query(Criteria.where("_id").is(new org.bson.types.ObjectId(id))), collection);
    if (res.getDeletedCount() == 0) return ResponseEntity.notFound().build();
    return ResponseEntity.ok(Map.of("message", "Deleted"));
  }

  @PutMapping("/records/{id}")
  public ResponseEntity<?> update(@PathVariable("id") String id, @RequestParam("collection") String collection, @RequestBody Map<String, Object> body) {
    if (collection == null || collection.isBlank()) return ResponseEntity.badRequest().body(Map.of("message", "collection is required"));
    Map<String, Object> data = (Map<String, Object>) body.getOrDefault("data", Map.of());
    Document setDoc = new Document(data);
    var update = new org.springframework.data.mongodb.core.query.Update();
    for (Map.Entry<String, Object> e : setDoc.entrySet()) {
      update.set(e.getKey(), e.getValue());
    }
    var res = mongoTemplate.updateFirst(new Query(Criteria.where("_id").is(new org.bson.types.ObjectId(id))), update, collection);
    if (res.getMatchedCount() == 0) return ResponseEntity.notFound().build();
    return ResponseEntity.ok(Map.of("message", "Updated"));
  }
}


