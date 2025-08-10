package com.example.excelmongo.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.License;
import io.swagger.v3.oas.models.servers.Server;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI customOpenAPI() {
        return new OpenAPI()
            .info(new Info()
                .title("Excel to MongoDB Converter API")
                .description("""
                    A powerful REST API for converting Excel files to MongoDB collections with intelligent upsert logic.
                    
                    ## Features:
                    - **Multi-format Support**: Excel (.xlsx, .xls), CSV, OpenDocument (.ods)
                    - **Multi-sheet Processing**: Handle complex Excel files with multiple sheets
                    - **Intelligent Upsert**: Automatic ID column detection and upsert operations
                    - **Collection Management**: Create, read, update, delete collections
                    - **Data Preview**: Preview Excel data before saving
                    
                    ## Key Endpoints:
                    - `POST /api/excel/upload` - Upload Excel and save to MongoDB
                    - `POST /api/excel/preview` - Preview Excel data without saving
                    - `GET /api/excel/collections` - List all collections
                    - `GET /api/excel/collections/{name}` - Get collection data
                    - `DELETE /api/excel/collections/{name}` - Delete collection
                    """)
                .version("1.0.0")
                .contact(new Contact()
                    .name("Excel to MongoDB Converter")
                    .email("support@example.com")
                    .url("https://github.com/your-repo"))
                .license(new License()
                    .name("MIT License")
                    .url("https://opensource.org/licenses/MIT")))
            .servers(List.of(
                new Server()
                    .url("http://localhost:8080")
                    .description("Development server"),
                new Server()
                    .url("https://api.example.com")
                    .description("Production server")
            ));
    }
}
