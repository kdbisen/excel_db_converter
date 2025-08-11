package com.example.excelmongo.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import io.swagger.v3.oas.models.servers.Server;
import io.swagger.v3.oas.models.tags.Tag;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/**
 * OpenAPI Configuration for Swagger UI
 * 
 * This configuration creates a professional and clean Swagger UI interface
 * with comprehensive documentation, examples, and organized API groups.
 */
@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI customOpenAPI() {
        return new OpenAPI()
            .info(createInfo())
            .servers(createServers())
            .tags(createTags());
    }

    /**
     * Create comprehensive API information
     */
    private Info createInfo() {
        return new Info()
            .title("🚀 Advanced Data Processing API")
            .description("""
                # Advanced Data Processing & Conversion Platform
                
                A comprehensive REST API for processing various data formats with advanced features:
                
                ## 🎯 **Core Features**
                
                ### 📊 **Excel Processing**
                - **Multi-format Support**: Excel (.xlsx, .xls), CSV, OpenDocument (.ods)
                - **Complex Structure Detection**: Auto-detects grouped, hierarchical, pivot-like structures
                - **Advanced Parsing**: Handles merged cells, multi-level headers, nested grouping
                - **Intelligent Upsert**: Smart ID detection and MongoDB integration
                - **Batch Processing**: Process multiple sheets and files efficiently
                
                ### 📄 **XML Processing**
                - **XPath Extraction**: Extract data using powerful XPath expressions
                - **Multiple Data Types**: Strings, numbers, booleans, node lists
                - **Namespace Support**: Handle XML namespaces in XPath expressions
                - **Structure Analysis**: Analyze XML structure and metadata
                - **Batch Extraction**: Process multiple XPath expressions at once
                
                ### 🗄️ **MongoDB Integration**
                - **Dynamic Collections**: Create collections per sheet automatically
                - **Upsert Operations**: Update existing records, insert new ones
                - **Data Validation**: Comprehensive validation and error handling
                - **Performance Optimization**: Indexing and caching support
                
                ## 🛠️ **Advanced Features**
                
                - **Error Handling**: Multiple fallback mechanisms with detailed error reporting
                - **File Type Detection**: Automatic detection using file signatures
                - **Encoding Support**: Multi-encoding support (UTF-8, ISO-8859-1, UTF-16, US-ASCII)
                - **Security**: Input validation, file size limits, and security measures
                - **Monitoring**: Comprehensive logging and performance metrics
                
                ## 📋 **API Groups**
                
                - **Excel to MongoDB**: Convert Excel files to MongoDB collections
                - **Advanced Excel**: Process complex Excel structures with grouping
                - **XML Processor**: Extract data from XML using XPath
                - **Collections**: Manage MongoDB collections and data
                - **Records**: CRUD operations for database records
                
                ## 🚀 **Quick Start**
                
                1. **Upload Excel File**: Use `/api/excel/upload` to convert Excel to MongoDB
                2. **Process Complex Excel**: Use `/api/advanced-excel/process` for complex structures
                3. **Extract XML Data**: Use `/api/xml/extract` with XPath expressions
                4. **Analyze Structure**: Use structure analysis endpoints to understand data
                
                ## 📖 **Documentation**
                
                Each endpoint includes:
                - Detailed descriptions with examples
                - Request/response schemas
                - Error handling information
                - Usage examples and best practices
                
                ## 🔧 **Configuration**
                
                - **File Size Limits**: 50MB for XML, 100MB for Excel
                - **Supported Formats**: Excel, CSV, XML, OpenDocument
                - **Database**: MongoDB with dynamic collection creation
                - **Caching**: Redis support for performance optimization
                
                ---
                
                **Built with ❤️ using Spring Boot, Apache POI, and MongoDB**
                """)
            .version("2.0.0")
            .contact(createContact())
            .license(createLicense());
    }

    /**
     * Create contact information
     */
    private Contact createContact() {
        return new Contact()
            .name("Advanced Data Processing Team")
            .email("support@dataprocessing.com")
            .url("https://github.com/advanced-data-processor");
    }

    /**
     * Create license information
     */
    private License createLicense() {
        return new License()
            .name("MIT License")
            .url("https://opensource.org/licenses/MIT");
    }

    /**
     * Create server configurations
     */
    private List<Server> createServers() {
        return List.of(
            new Server()
                .url("http://localhost:8080")
                .description("Local Development Server"),
            new Server()
                .url("https://api.dataprocessing.com")
                .description("Production Server"),
            new Server()
                .url("https://staging-api.dataprocessing.com")
                .description("Staging Server")
        );
    }

    /**
     * Create organized API tags
     */
    private List<Tag> createTags() {
        return List.of(
            new Tag()
                .name("Excel to MongoDB Converter")
                .description("""
                    Convert Excel files to MongoDB collections with intelligent upsert logic.
                    
                    **Key Features:**
                    - Multi-format support (Excel, CSV, OpenDocument)
                    - Automatic ID column detection
                    - Upsert operations with conflict resolution
                    - Multi-sheet processing
                    - Data validation and error handling
                    
                    **Use Cases:**
                    - Data migration from Excel to MongoDB
                    - Regular data updates and synchronization
                    - Batch processing of multiple files
                    - Data validation and quality checks
                    """),
            
            new Tag()
                .name("Advanced Excel Processor")
                .description("""
                    Process complex Excel files with advanced features for enterprise use.
                    
                    **Advanced Features:**
                    - Complex structure detection (grouped, hierarchical, pivot-like)
                    - Multi-level header processing
                    - Nested grouping and outline levels
                    - Merged cell handling
                    - Structure analysis and metadata extraction
                    
                    **Use Cases:**
                    - Enterprise Excel reports with complex layouts
                    - Financial data with grouping and summaries
                    - Sales reports with pivot-like structures
                    - Data analysis and transformation
                    """),
            
            new Tag()
                .name("XML Processor")
                .description("""
                    Extract data from XML files using powerful XPath expressions.
                    
                    **XPath Features:**
                    - Complex XPath expressions with conditions
                    - Namespace support and handling
                    - Multiple data type extraction
                    - Batch processing of multiple expressions
                    - Structure analysis and validation
                    
                    **Use Cases:**
                    - XML data extraction and transformation
                    - API response processing
                    - Configuration file parsing
                    - Data validation and verification
                    """),
            
            new Tag()
                .name("Collections Management")
                .description("""
                    Manage MongoDB collections and perform CRUD operations.
                    
                    **Features:**
                    - Collection existence checking
                    - Data retrieval with pagination
                    - Collection deletion and cleanup
                    - Data validation and integrity checks
                    
                    **Use Cases:**
                    - Database administration
                    - Data cleanup and maintenance
                    - Collection management
                    - Data retrieval and reporting
                    """),
            
            new Tag()
                .name("Records Management")
                .description("""
                    Perform CRUD operations on database records.
                    
                    **Operations:**
                    - Create, Read, Update, Delete records
                    - Search and filtering capabilities
                    - Pagination and sorting
                    - Bulk operations support
                    
                    **Use Cases:**
                    - Record management and maintenance
                    - Data updates and corrections
                    - Search and retrieval operations
                    - Data cleanup and validation
                    """),
            
            new Tag()
                .name("System Status")
                .description("""
                    Monitor system health and status information.
                    
                    **Monitoring:**
                    - Database connection status
                    - System uptime and performance
                    - Service health checks
                    - Configuration information
                    
                    **Use Cases:**
                    - System monitoring and health checks
                    - Performance monitoring
                    - Troubleshooting and diagnostics
                    - Service status verification
                    """)
        );
    }
}
