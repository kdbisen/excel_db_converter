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

  public boolean collectionExists(String collectionName) {
      return mongoTemplate.collectionExists(collectionName);
  }

  public void saveToCollection(String collectionName, List<Map<String, Object>> data) {
      if (data == null || data.isEmpty()) {
          throw new IllegalArgumentException("Data cannot be null or empty");
      }
      
      // Convert maps to documents and insert
      List<Document> documents = data.stream()
          .map(Document::new)
          .toList();
      
      mongoTemplate.insert(documents, collectionName);
  }

  public UpsertResult upsertWithIdColumn(String collectionName, String idColumn, List<Map<String, Object>> rows) {
        long upsertedCount = 0;
        long modifiedCount = 0;
        long skippedCount = 0;

        for (Map<String, Object> row : rows) {
            Object idValue = row.get(idColumn);
            if (idValue == null) {
                // Skip rows without ID value
                skippedCount++;
                continue;
            }

            try {
                // Check if document exists
                Query query = new Query(Criteria.where(idColumn).is(idValue));
                Document existingDoc = mongoTemplate.findOne(query, Document.class, collectionName);

                if (existingDoc != null) {
                    // Update existing document
                    Update update = new Update();
                    for (Map.Entry<String, Object> entry : row.entrySet()) {
                        update.set(entry.getKey(), entry.getValue());
                    }
                    update.set("updatedAt", new java.util.Date());
                    
                    mongoTemplate.updateFirst(query, update, collectionName);
                    modifiedCount++;
                } else {
                    // Insert new document
                    Document newDoc = new Document(row);
                    newDoc.put("createdAt", new java.util.Date());
                    newDoc.put("updatedAt", new java.util.Date());
                    
                    mongoTemplate.insert(newDoc, collectionName);
                    upsertedCount++;
                }
            } catch (Exception e) {
                // Skip problematic rows
                skippedCount++;
                System.err.println("Error processing row with " + idColumn + "=" + idValue + ": " + e.getMessage());
            }
        }

        return new UpsertResult(upsertedCount, modifiedCount, skippedCount);
    }

    public List<String> getAllCollections() {
        return mongoTemplate.getCollectionNames().stream()
            .filter(name -> !name.startsWith("system."))
            .toList();
    }

    public List<Map<String, Object>> getCollectionData(String collectionName, int limit, int skip) {
        Query query = new Query();
        query.limit(limit);
        query.skip(skip);
        
        return mongoTemplate.find(query, Document.class, collectionName)
            .stream()
            .map(doc -> (Map<String, Object>) new java.util.HashMap<>(doc))
            .toList();
    }

    public long getCollectionCount(String collectionName) {
        return mongoTemplate.count(new Query(), collectionName);
    }

    public boolean deleteCollection(String collectionName) {
        try {
            mongoTemplate.getCollection(collectionName).drop();
            return true;
        } catch (Exception e) {
            return false;
        }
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

    public static class UpsertResult {
        private final long upsertedCount;
        private final long modifiedCount;
        private final long skippedCount;

        public UpsertResult(long upsertedCount, long modifiedCount, long skippedCount) {
            this.upsertedCount = upsertedCount;
            this.modifiedCount = modifiedCount;
            this.skippedCount = skippedCount;
        }

        public long getUpsertedCount() { return upsertedCount; }
        public long getModifiedCount() { return modifiedCount; }
        public long getSkippedCount() { return skippedCount; }
    }
}


