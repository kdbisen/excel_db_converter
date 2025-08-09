package com.example.excelmongo.controller;

import org.bson.Document;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class StatusController {
  private final MongoTemplate mongoTemplate;

  @Autowired
  public StatusController(MongoTemplate mongoTemplate) {
    this.mongoTemplate = mongoTemplate;
  }

  @GetMapping("/status")
  public Map<String, Object> status() {
    Map<String, Object> resp = new HashMap<>();
    Map<String, Object> mongo = new HashMap<>();
    boolean connected = false;
    String state = "disconnected";
    try {
      mongoTemplate.getDb().runCommand(new Document("ping", 1));
      connected = true;
      state = "connected";
    } catch (Exception ignored) {}
    mongo.put("connected", connected);
    mongo.put("state", state);
    resp.put("mongo", mongo);
    resp.put("redis", "disabled");
    resp.put("uptimeSec", (int) (System.currentTimeMillis() / 1000));
    return resp;
  }
}


