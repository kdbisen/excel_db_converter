package com.example.excelmongo.service;

import com.mongodb.client.result.DeleteResult;
import com.mongodb.client.result.UpdateResult;
import org.apache.commons.math3.ml.neuralnet.UpdateAction;
import org.bson.Document;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
public class DynamicMongoService {
  private final MongoTemplate mongoTemplate;

  public DynamicMongoService(MongoTemplate mongoTemplate) {
    this.mongoTemplate = mongoTemplate;
  }

  public static String collectionNameFromSheet(String sheet) {
    String slug = sheet.toLowerCase().replaceAll("[^a-z0-9]+", "_").replaceAll("^_+|_+$", "");
    if (slug.isEmpty()) slug = "sheet";
    return "ingest_" + slug;
  }

  public UpsertCounts upsertRows(String collection, String uniqueKey, List<Map<String, Object>> rows) {
    long upserted = 0;
    long modified = 0;
    for (Map<String, Object> row : rows) {
      Object idVal = row.getOrDefault(uniqueKey, null);
      if (idVal == null) {
        // insert new doc
        mongoTemplate.insert(new Document(row), collection);
        upserted++;
      } else {
        Query q = new Query(Criteria.where(uniqueKey).is(idVal));
        Document doc = new Document(row);
        Update update = new Update();
        for (Map.Entry<String, Object> e : doc.entrySet()) {
          update.set(e.getKey(), e.getValue());
        }
        UpdateResult res = mongoTemplate.upsert(q, update, collection);
        if (res.getMatchedCount() == 0 && res.getUpsertedId() != null) {
          upserted++;
        } else if (res.getMatchedCount() > 0) {
          modified++;
        }
      }
    }
    return new UpsertCounts(upserted, modified);
  }

  public long deleteMissing(String collection, String uniqueKey, List<Object> keysInFile) {
    Query q = new Query(Criteria.where(uniqueKey).nin(keysInFile));
    DeleteResult res = mongoTemplate.remove(q, collection);
    return res.getDeletedCount();
  }

  public static class UpsertCounts {
    private final long upserted;
    private final long modified;

    public UpsertCounts(long upserted, long modified) {
      this.upserted = upserted;
      this.modified = modified;
    }

    public long upserted() { return upserted; }
    public long modified() { return modified; }
  }
}


