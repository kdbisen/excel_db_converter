package com.example.excelmongo.controller;

import com.example.excelmongo.service.DynamicMongoService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/collections")
@CrossOrigin(origins = {"http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000", "http://127.0.0.1:3000"})
public class CollectionController {

    @Autowired
    private DynamicMongoService mongoService;

    @GetMapping("/{collectionName}/exists")
    public ResponseEntity<Map<String, Boolean>> checkCollectionExists(@PathVariable String collectionName) {
        boolean exists = mongoService.collectionExists(collectionName);
        return ResponseEntity.ok(Map.of("exists", exists));
    }

    @PostMapping("/save")
    public ResponseEntity<Map<String, Object>> saveToCollection(@RequestBody SaveRequest request) {
        try {
            String collectionName = request.getCollectionName();
            List<Map<String, Object>> data = request.getData();
            
            // Save all data to the collection
            mongoService.saveToCollection(collectionName, data);
            
            return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Data saved successfully",
                "collectionName", collectionName,
                "rowsSaved", data.size()
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", e.getMessage()
            ));
        }
    }

    public static class SaveRequest {
        private String collectionName;
        private List<Map<String, Object>> data;

        public String getCollectionName() {
            return collectionName;
        }

        public void setCollectionName(String collectionName) {
            this.collectionName = collectionName;
        }

        public List<Map<String, Object>> getData() {
            return data;
        }

        public void setData(List<Map<String, Object>> data) {
            this.data = data;
        }
    }
}
