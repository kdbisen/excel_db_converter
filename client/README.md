# Bank KYC Management System

A comprehensive React TypeScript application for managing Know Your Customer (KYC) onboarding processes with dynamic forms based on country and member type requirements.

## Features

### 🏦 KYC Management
- **Dynamic Form Generation**: Questions automatically adapt based on country and member type
- **Multi-Country Support**: Pre-configured for US, India, UK, and Singapore
- **Member Type Classification**: 
  - Core Members (Owners/Directors)
  - Beneficial Owners (>25% Ownership)
  - Inherited Members (Successors/Heirs)
  - Appendix Members (Signatories/Nominees)
  - Additional Members (Employees/Users)

### 📊 Data Management with AG Grid
- **Advanced Data Grid**: Sort, filter, and paginate KYC records
- **Export Capabilities**: Export to CSV and Excel formats
- **Real-time Updates**: Status changes and data modifications
- **Responsive Design**: Works on desktop and mobile devices

### 🔄 Workflow Management
- **Status Tracking**: Draft → Submitted → Approved/Rejected
- **Document Management**: File upload and verification tracking
- **Audit Trail**: Complete history of changes and updates

### 📁 Excel Integration
- **File Upload**: Drag-and-drop Excel file support
- **Multiple Formats**: .xlsx, .xls, .csv, .ods
- **Data Preview**: Real-time preview before processing
- **MongoDB Integration**: Save processed data to database

## Technology Stack

- **Frontend**: React 19 + TypeScript
- **UI Framework**: Ant Design 5
- **Data Grid**: AG Grid Community
- **File Upload**: React Dropzone
- **HTTP Client**: Axios
- **Build Tool**: Vite

## Getting Started

### Prerequisites
- Node.js 18+ 
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd excel_db_converter/client
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start development server**
   ```bash
   npm run dev
   ```

4. **Open browser**
   Navigate to `http://localhost:5173`

## Usage

### Dashboard
- View KYC statistics and recent activity
- Quick access to create new KYC records
- Overview of pending, approved, and rejected applications

### KYC Management
- **Create New KYC**: Click "New KYC Record" button
- **Select Country**: Choose from US, India, UK, Singapore
- **Select Member Type**: Choose appropriate member classification
- **Fill Form**: Dynamic questions appear based on selection
- **Save/Submit**: Save as draft or submit for review

### Excel Upload
- Drag and drop Excel files or click to browse
- Preview data before processing
- Export processed data to CSV/Excel
- Save to MongoDB database

## Country-Specific Requirements

### United States (US)
- **Required Documents**: SSN, Passport, FATCA Declaration
- **Special Fields**: Political Exposure Person (PEP) screening
- **Tax Compliance**: FATCA requirements

### India (IN)
- **Required Documents**: PAN Card, Aadhaar (optional), Passport
- **Special Fields**: Source of wealth declaration
- **Tax Compliance**: PAN-based identification

### United Kingdom (UK)
- **Required Documents**: National Insurance Number, Passport
- **Special Fields**: UBO register compliance
- **Tax Compliance**: NIN-based identification

### Singapore (SG)
- **Required Documents**: NRIC, Tax Reference Number
- **Special Fields**: Enhanced due diligence for high-risk countries
- **Tax Compliance**: Local tax system requirements

## Member Type Questions

### Core Members
- Full legal name and identification
- Government-issued ID details
- Proof of address
- Tax identification numbers
- PEP status and source of wealth
- Signature specimens

### Beneficial Owners
- Ownership percentage details
- Control rights verification
- Source of funds for ownership
- Enhanced due diligence requirements

### Inherited Members
- Proof of inheritance/succession
- Previous owner details
- Transfer circumstances
- Tax implications

### Appendix Members
- Identity verification
- Authorization letters/mandates
- Role and access scope
- Background checks

### Additional Members
- Employment verification
- Role descriptions
- Delegated powers
- Contact information

## Data Export

The system supports multiple export formats:

### CSV Export
- Comma-separated values format
- Compatible with Excel and other spreadsheet applications
- Includes all KYC data fields

### Excel Export
- Native Excel format (.xlsx)
- Preserves formatting and data types
- Multiple sheets for different data categories

## API Integration

The application is designed to work with a Spring Boot backend:

- **Base URL**: `http://localhost:8080`
- **Endpoints**:
  - `POST /api/upload/preview` - Excel file preview
  - `GET /api/collections/{name}/exists` - Check collection existence
  - `POST /api/collections/save` - Save data to MongoDB

## Development

### Project Structure
```
src/
├── components/
│   ├── KYCForm.tsx          # Dynamic KYC form component
│   ├── KYCDataGrid.tsx      # AG Grid data display
│   └── KYCDetailView.tsx    # Detailed record view
├── types/
│   └── kyc.ts              # TypeScript type definitions
├── App.tsx                 # Main application component
└── main.tsx               # Application entry point
```

### Available Scripts
- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run lint` - Run ESLint
- `npm run preview` - Preview production build

### Environment Variables
Create a `.env` file in the client directory:
```env
VITE_API_BASE=http://localhost:8080
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

This project is licensed under the MIT License.

## Support

For support and questions, please contact the development team or create an issue in the repository.
