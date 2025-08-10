package com.example.excelmongo.controller;

import com.example.excelmongo.service.ExcelService;
import com.example.excelmongo.service.DynamicMongoService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/excel")
@CrossOrigin(origins = {"http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000", "http://127.0.0.1:3000"})
@Tag(name = "Excel to MongoDB Converter", description = "APIs for converting Excel files to MongoDB collections with intelligent upsert logic")
public class ExcelController {

    @Autowired
    private ExcelService excelService;

    @Autowired
    private DynamicMongoService mongoService;

    @Operation(
        summary = "Upload Excel file and save to MongoDB",
        description = """
            Upload an Excel file and save its data to MongoDB collections with intelligent upsert logic.
            
            **Features:**
            - Supports Excel (.xlsx, .xls), CSV, and OpenDocument (.ods) files
            - Processes multiple sheets automatically
            - Intelligent ID column detection for upsert operations
            - Creates separate collections for each sheet
            - Handles complex Excel structures
            - **NEW**: File parameter is optional - can use predefined file path
            
            **Upsert Logic:**
            - If ID column is provided, uses it for upsert operations
            - If not provided, automatically detects the best ID column
            - Updates existing records, inserts new ones
            - Skips records with missing ID values
            
            **File Options:**
            - Upload a file directly (traditional way)
            - Use predefined file path (for testing/automation)
            """
    )
    @ApiResponses(value = {
        @ApiResponse(
            responseCode = "200",
            description = "Excel data processed successfully",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(implementation = UploadResponse.class),
                examples = @ExampleObject(
                    name = "Success Response",
                    value = """
                        {
                          "success": true,
                          "message": "Excel data processed successfully",
                          "totalUpserted": 150,
                          "totalModified": 25,
                          "totalSkipped": 5,
                          "sheets": {
                            "Sheet1": {
                              "upserted": 100,
                              "modified": 15,
                              "skipped": 2,
                              "idColumn": "id",
                              "collectionName": "users_Sheet1"
                            },
                            "Sheet2": {
                              "upserted": 50,
                              "modified": 10,
                              "skipped": 3,
                              "idColumn": "code",
                              "collectionName": "users_Sheet2"
                            }
                          },
                          "originalFileName": "data.xlsx",
                          "fileSize": 1024000
                        }
                        """
                )
            )
        ),
        @ApiResponse(
            responseCode = "400",
            description = "Bad request - Invalid file or processing error",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(
                    name = "Error Response",
                    value = """
                        {
                          "success": false,
                          "error": "No data found in Excel file",
                          "details": "IllegalArgumentException"
                        }
                        """
                )
            )
        )
    })
    @PostMapping("/upload")
    public ResponseEntity<Map<String, Object>> uploadExcel(
            @Parameter(description = "Excel file to upload (optional if using predefined file path)", required = false)
            @RequestParam(value = "file", required = false) MultipartFile file,
            
            @Parameter(description = "Base name for MongoDB collections", required = true, example = "users")
            @RequestParam("collectionName") String collectionName,
            
            @Parameter(description = "Column name to use as ID for upsert operations. If not provided, will auto-detect", required = false, example = "id")
            @RequestParam(value = "idColumn", required = false) String idColumn,
            
            @Parameter(description = "Specific sheet name to process. If not provided, processes all sheets", required = false, example = "Sheet1")
            @RequestParam(value = "sheetName", required = false) String sheetName,
            
            @Parameter(description = "Enable upsert mode. If false, will only insert new records", required = false, example = "true")
            @RequestParam(value = "upsertMode", defaultValue = "true") boolean upsertMode,
            
            @Parameter(description = "Predefined file path to use instead of uploaded file (for testing)", required = false, example = "/path/to/sample.xlsx")
            @RequestParam(value = "filePath", required = false, defaultValue = "") String filePath) {
        
        try {
            // Determine which file to use
            String fileName;
            java.io.InputStream inputStream;
            
            if (file != null && !file.isEmpty()) {
                // Use uploaded file
                fileName = file.getOriginalFilename();
                inputStream = file.getInputStream();
            } else if (filePath != null && !filePath.trim().isEmpty()) {
                // Use predefined file path
                java.io.File predefinedFile = new java.io.File(filePath);
                if (!predefinedFile.exists()) {
                    return ResponseEntity.badRequest().body(Map.of(
                        "success", false,
                        "error", "File not found at path: " + filePath
                    ));
                }
                fileName = predefinedFile.getName();
                inputStream = new java.io.FileInputStream(predefinedFile);
            } else {
                return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Either file upload or filePath must be provided"
                ));
            }
            
            // Parse Excel file
            Map<String, List<Map<String, Object>>> allSheets = excelService.parseAllSheets(inputStream, fileName);
            
            if (allSheets.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "No data found in Excel file"
                ));
            }

            // If specific sheet is requested, process only that sheet
            if (sheetName != null && !sheetName.isEmpty()) {
                if (!allSheets.containsKey(sheetName)) {
                    return ResponseEntity.badRequest().body(Map.of(
                        "success", false,
                        "error", "Sheet '" + sheetName + "' not found. Available sheets: " + allSheets.keySet()
                    ));
                }
                allSheets = Map.of(sheetName, allSheets.get(sheetName));
            }

            // Process each sheet
            Map<String, Object> results = new java.util.HashMap<>();
            long totalUpserted = 0;
            long totalModified = 0;
            long totalSkipped = 0;

            for (Map.Entry<String, List<Map<String, Object>>> entry : allSheets.entrySet()) {
                String currentSheet = entry.getKey();
                List<Map<String, Object>> rows = entry.getValue();
                
                if (rows.isEmpty()) {
                    results.put(currentSheet, Map.of(
                        "upserted", 0,
                        "modified", 0,
                        "skipped", 0,
                        "error", "No data in sheet"
                    ));
                    continue;
                }

                // Determine ID column if not provided
                String finalIdColumn = idColumn;
                if (finalIdColumn == null || finalIdColumn.isEmpty()) {
                    finalIdColumn = determineIdColumn(rows);
                }

                // Create collection name for this sheet
                String sheetCollectionName = collectionName + "_" + currentSheet.replaceAll("[^a-zA-Z0-9]", "_");

                // Save to MongoDB with upsert logic
                DynamicMongoService.UpsertResult result;
                if (upsertMode && finalIdColumn != null) {
                    result = mongoService.upsertWithIdColumn(sheetCollectionName, finalIdColumn, rows);
                } else {
                    // Simple insert without upsert
                    mongoService.saveToCollection(sheetCollectionName, rows);
                    result = new DynamicMongoService.UpsertResult(rows.size(), 0, 0);
                }

                results.put(currentSheet, Map.of(
                    "upserted", result.getUpsertedCount(),
                    "modified", result.getModifiedCount(),
                    "skipped", result.getSkippedCount(),
                    "idColumn", finalIdColumn,
                    "collectionName", sheetCollectionName
                ));

                totalUpserted += result.getUpsertedCount();
                totalModified += result.getModifiedCount();
                totalSkipped += result.getSkippedCount();
            }

            // Calculate file size
            long fileSize = 0;
            if (file != null) {
                fileSize = file.getSize();
            } else if (filePath != null) {
                java.io.File predefinedFile = new java.io.File(filePath);
                fileSize = predefinedFile.length();
            }

            return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Excel data processed successfully",
                "totalUpserted", totalUpserted,
                "totalModified", totalModified,
                "totalSkipped", totalSkipped,
                "sheets", results,
                "originalFileName", fileName,
                "fileSize", fileSize,
                "source", file != null ? "uploaded" : "predefined_path"
            ));

        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", e.getMessage(),
                "details", e.getClass().getSimpleName()
            ));
        }
    }

    @Operation(
        summary = "Preview Excel file without saving to database",
        description = """
            Preview the contents of an Excel file without saving to MongoDB.
            Useful for examining data structure before uploading.
            
            **File Options:**
            - Upload a file directly (traditional way)
            - Use predefined file path (for testing/automation)
            
            **Returns:**
            - Total row count for each sheet
            - Preview of first N rows (configurable)
            - Column headers
            - Suggested ID column for upsert operations
            """
    )
    @ApiResponses(value = {
        @ApiResponse(
            responseCode = "200",
            description = "Excel preview generated successfully",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(
                    name = "Preview Response",
                    value = """
                        {
                          "success": true,
                          "fileName": "data.xlsx",
                          "sheets": {
                            "Sheet1": {
                              "totalRows": 1000,
                              "previewRows": [
                                {"id": 1, "name": "John Doe", "email": "john@example.com"},
                                {"id": 2, "name": "Jane Smith", "email": "jane@example.com"}
                              ],
                              "headers": ["id", "name", "email"],
                              "suggestedIdColumn": "id"
                            }
                          }
                        }
                        """
                )
            )
        )
    })
    @PostMapping("/preview")
    public ResponseEntity<Map<String, Object>> previewExcel(
            @Parameter(description = "Excel file to preview (optional if using predefined file path)", required = false)
            @RequestParam(value = "file", required = false) MultipartFile file,
            
            @Parameter(description = "Specific sheet name to preview. If not provided, previews all sheets", required = false, example = "Sheet1")
            @RequestParam(value = "sheetName", required = false) String sheetName,
            
            @Parameter(description = "Maximum number of rows to preview per sheet", required = false, example = "10")
            @RequestParam(value = "maxRows", defaultValue = "10") int maxRows,
            
            @Parameter(description = "Predefined file path to use instead of uploaded file (for testing)", required = false, example = "/path/to/sample.xlsx")
            @RequestParam(value = "filePath", required = false) String filePath) {
        
        try {
            // Determine which file to use
            String fileName;
            java.io.InputStream inputStream;
            
            if (file != null && !file.isEmpty()) {
                // Use uploaded file
                fileName = file.getOriginalFilename();
                inputStream = file.getInputStream();
            } else if (filePath != null && !filePath.trim().isEmpty()) {
                // Use predefined file path
                java.io.File predefinedFile = new java.io.File(filePath);
                if (!predefinedFile.exists()) {
                    return ResponseEntity.badRequest().body(Map.of(
                        "success", false,
                        "error", "File not found at path: " + filePath
                    ));
                }
                fileName = predefinedFile.getName();
                inputStream = new java.io.FileInputStream(predefinedFile);
            } else {
                return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Either file upload or filePath must be provided"
                ));
            }
            
            Map<String, List<Map<String, Object>>> allSheets = excelService.parseAllSheets(inputStream, fileName);
            
            if (allSheets.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "No data found in Excel file"
                ));
            }

            Map<String, Object> preview = new java.util.HashMap<>();
            
            for (Map.Entry<String, List<Map<String, Object>>> entry : allSheets.entrySet()) {
                String currentSheet = entry.getKey();
                List<Map<String, Object>> rows = entry.getValue();
                
                // Limit preview rows
                List<Map<String, Object>> previewRows = rows.stream()
                    .limit(maxRows)
                    .toList();

                preview.put(currentSheet, Map.of(
                    "totalRows", rows.size(),
                    "previewRows", previewRows,
                    "headers", rows.isEmpty() ? List.of() : new java.util.ArrayList<>(rows.get(0).keySet()),
                    "suggestedIdColumn", determineIdColumn(rows)
                ));
            }

            return ResponseEntity.ok(Map.of(
                "success", true,
                "fileName", fileName,
                "sheets", preview,
                "source", file != null ? "uploaded" : "predefined_path"
            ));

        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", e.getMessage()
            ));
        }
    }

    @Operation(
        summary = "Get all available collections",
        description = "Retrieve a list of all MongoDB collections created by this application"
    )
    @ApiResponses(value = {
        @ApiResponse(
            responseCode = "200",
            description = "Collections retrieved successfully",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(
                    name = "Collections Response",
                    value = """
                        {
                          "success": true,
                          "collections": ["users_Sheet1", "products_Sheet1", "orders_Sheet1"],
                          "count": 3
                        }
                        """
                )
            )
        )
    })
    @GetMapping("/collections")
    public ResponseEntity<Map<String, Object>> getCollections() {
        try {
            List<String> collections = mongoService.getAllCollections();
            return ResponseEntity.ok(Map.of(
                "success", true,
                "collections", collections,
                "count", collections.size()
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", e.getMessage()
            ));
        }
    }

    @Operation(
        summary = "Get data from a specific collection",
        description = """
            Retrieve data from a specific MongoDB collection with pagination support.
            
            **Pagination:**
            - Use `limit` to control number of records returned
            - Use `skip` to implement pagination
            """
    )
    @ApiResponses(value = {
        @ApiResponse(
            responseCode = "200",
            description = "Collection data retrieved successfully",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(
                    name = "Collection Data Response",
                    value = """
                        {
                          "success": true,
                          "collectionName": "users_Sheet1",
                          "data": [
                            {"_id": "...", "id": 1, "name": "John Doe", "email": "john@example.com"},
                            {"_id": "...", "id": 2, "name": "Jane Smith", "email": "jane@example.com"}
                          ],
                          "totalCount": 1000,
                          "returnedCount": 2,
                          "limit": 100,
                          "skip": 0
                        }
                        """
                )
            )
        )
    })
    @GetMapping("/collections/{collectionName}")
    public ResponseEntity<Map<String, Object>> getCollectionData(
            @Parameter(description = "Name of the collection to retrieve data from", required = true, example = "users_Sheet1")
            @PathVariable String collectionName,
            
            @Parameter(description = "Maximum number of records to return", required = false, example = "100")
            @RequestParam(value = "limit", defaultValue = "100") int limit,
            
            @Parameter(description = "Number of records to skip for pagination", required = false, example = "0")
            @RequestParam(value = "skip", defaultValue = "0") int skip) {
        
        try {
            List<Map<String, Object>> data = mongoService.getCollectionData(collectionName, limit, skip);
            long totalCount = mongoService.getCollectionCount(collectionName);
            
            return ResponseEntity.ok(Map.of(
                "success", true,
                "collectionName", collectionName,
                "data", data,
                "totalCount", totalCount,
                "returnedCount", data.size(),
                "limit", limit,
                "skip", skip
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", e.getMessage()
            ));
        }
    }

    @Operation(
        summary = "Delete a collection",
        description = "Permanently delete a MongoDB collection and all its data"
    )
    @ApiResponses(value = {
        @ApiResponse(
            responseCode = "200",
            description = "Collection deleted successfully",
            content = @Content(
                mediaType = "application/json",
                examples = @ExampleObject(
                    name = "Delete Response",
                    value = """
                        {
                          "success": true,
                          "deleted": true,
                          "collectionName": "users_Sheet1"
                        }
                        """
                )
            )
        )
    })
    @DeleteMapping("/collections/{collectionName}")
    public ResponseEntity<Map<String, Object>> deleteCollection(
            @Parameter(description = "Name of the collection to delete", required = true, example = "users_Sheet1")
            @PathVariable String collectionName) {
        try {
            boolean deleted = mongoService.deleteCollection(collectionName);
            return ResponseEntity.ok(Map.of(
                "success", true,
                "deleted", deleted,
                "collectionName", collectionName
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                "success", false,
                "error", e.getMessage()
            ));
        }
    }

    /**
     * Determine the best ID column from the data
     */
    private String determineIdColumn(List<Map<String, Object>> rows) {
        if (rows.isEmpty()) return null;

        Map<String, Object> firstRow = rows.get(0);
        List<String> possibleIdColumns = List.of("id", "_id", "ID", "Id", "key", "Key", "KEY", "code", "Code", "CODE");
        
        // Check for common ID column names
        for (String column : possibleIdColumns) {
            if (firstRow.containsKey(column)) {
                return column;
            }
        }

        // Check for unique columns (columns where all values are unique)
        for (String column : firstRow.keySet()) {
            if (isUniqueColumn(rows, column)) {
                return column;
            }
        }

        // Return the first column as fallback
        return firstRow.keySet().iterator().next();
    }

    /**
     * Check if a column has unique values
     */
    private boolean isUniqueColumn(List<Map<String, Object>> rows, String columnName) {
        java.util.Set<Object> values = new java.util.HashSet<>();
        for (Map<String, Object> row : rows) {
            Object value = row.get(columnName);
            if (value != null && !values.add(value)) {
                return false; // Duplicate found
            }
        }
        return true;
    }

    // Schema classes for Swagger documentation
    @Schema(description = "Upload response structure")
    public static class UploadResponse {
        @Schema(description = "Whether the operation was successful", example = "true")
        public boolean success;
        
        @Schema(description = "Success or error message", example = "Excel data processed successfully")
        public String message;
        
        @Schema(description = "Total number of new records inserted", example = "150")
        public long totalUpserted;
        
        @Schema(description = "Total number of existing records updated", example = "25")
        public long totalModified;
        
        @Schema(description = "Total number of records skipped due to errors", example = "5")
        public long totalSkipped;
        
        @Schema(description = "Results for each sheet processed")
        public Map<String, Object> sheets;
        
        @Schema(description = "Original filename", example = "data.xlsx")
        public String originalFileName;
        
        @Schema(description = "File size in bytes", example = "1024000")
        public long fileSize;
    }
}
