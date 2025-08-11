import { useState, useEffect } from 'react';
import axios from 'axios';
import { useDropzone } from 'react-dropzone';
import { Button, Input, Typography, Space, message, Card, Modal, Layout, Menu } from 'antd';
import { 
  UserAddOutlined, 
  FileExcelOutlined, 
  DashboardOutlined,
  BankOutlined
} from '@ant-design/icons';
import './App.css';
import { AgGridReact } from 'ag-grid-react';
import type { ColDef, GridOptions, GridReadyEvent, GridApi, CellValueChangedEvent } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import 'ag-grid-community/styles/agGridAlpineFont.css';

// Import KYC components
import KYCFormComponent from './components/KYCForm';
import KYCDataGrid from './components/KYCDataGrid';
import KYCDetailView from './components/KYCDetailView';
import type { KYCData } from './types/kyc-simple';

const { Title, Text } = Typography;
const { Header, Content, Sider } = Layout;


// Define proper types
interface GridDataRow {
  [key: string]: string | number | boolean | undefined;
  _id?: string;
}

interface SheetData {
  sheet: string;
  headers: string[];
  previewRows: GridDataRow[];
}

interface ApiResponse {
  sheets: SheetData[];
}

interface CollectionExistsResponse {
  exists: boolean;
}

const API_BASE: string = (import.meta as { env?: { VITE_API_BASE?: string } }).env?.VITE_API_BASE || 'http://localhost:8080';
const http = axios.create({ baseURL: API_BASE });

function App() {
  // Excel upload state
  const [file, setFile] = useState<File | null>(null);
  const [gridData, setGridData] = useState<GridDataRow[]>([
    { test: 'Test Data 1' },
    { test: 'Test Data 2' }
  ]);
  const [columnDefs, setColumnDefs] = useState<ColDef[]>([
    { field: 'test', headerName: 'Test Column', sortable: true, filter: true, resizable: true }
  ]);
  const [loading, setLoading] = useState(false);
  const [collectionName, setCollectionName] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [gridApi, setGridApi] = useState<GridApi | null>(null);

  // KYC state
  const [kycData, setKycData] = useState<KYCData[]>([]);
  const [selectedKycRecord, setSelectedKycRecord] = useState<KYCData | null>(null);
  const [showKycDetail, setShowKycDetail] = useState(false);
  const [showKycForm, setShowKycForm] = useState(false);
  const [editingKycRecord, setEditingKycRecord] = useState<KYCData | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');

  // Sample KYC data for demonstration
  useEffect(() => {
    const sampleKycData: KYCData[] = [
      {
        id: 'kyc_001',
        formId: 'core_us',
        memberType: 'core',
        countryCode: 'US',
        answers: {
          full_name: 'John Doe',
          date_of_birth: '1985-03-15',
          ssn: '123-45-6789',
          passport_number: 'US123456789',
          address: '123 Main St, New York, NY 10001',
          pep_status: false,
          source_of_wealth: 'Employment',
          fatca_declaration: true
        },
        documents: [],
        status: 'approved',
        createdAt: new Date('2024-01-15'),
        updatedAt: new Date('2024-01-20')
      },
      {
        id: 'kyc_002',
        formId: 'beneficial_owner_in',
        memberType: 'beneficial_owner',
        countryCode: 'IN',
        answers: {
          full_name: 'Priya Sharma',
          date_of_birth: '1990-07-22',
          pan_number: 'ABCDE1234F',
          aadhaar_number: '123456789012',
          passport_number: 'IN987654321',
          address: '456 Park Street, Mumbai, MH 400001',
          pep_status: false,
          ownership_percentage: 35,
          source_of_funds: 'Business Profits'
        },
        documents: [],
        status: 'submitted',
        createdAt: new Date('2024-01-18'),
        updatedAt: new Date('2024-01-19')
      },
      {
        id: 'kyc_003',
        formId: 'inherited_uk',
        memberType: 'inherited',
        countryCode: 'UK',
        answers: {
          full_name: 'Emma Wilson',
          date_of_birth: '1988-11-08',
          inheritance_date: '2023-12-01',
          previous_owner_name: 'Robert Wilson',
          estate_tax_declaration: true
        },
        documents: [],
        status: 'draft',
        createdAt: new Date('2024-01-10'),
        updatedAt: new Date('2024-01-10')
      }
    ];
    setKycData(sampleKycData);
  }, []);

  // Debug effect to log data changes
  useEffect(() => {
    console.log('Grid data changed:', gridData);
    console.log('Column definitions changed:', columnDefs);
  }, [gridData, columnDefs]);

  // KYC handlers
  const handleKycSave = (data: KYCData) => {
    setKycData(prev => {
      const existingIndex = prev.findIndex(item => item.id === data.id);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = data;
        return updated;
      } else {
        return [...prev, data];
      }
    });
    setShowKycForm(false);
    setEditingKycRecord(null);
  };

  const handleKycSubmit = (data: KYCData) => {
    setKycData(prev => {
      const existingIndex = prev.findIndex(item => item.id === data.id);
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = data;
        return updated;
      } else {
        return [...prev, data];
      }
    });
    setShowKycForm(false);
    setEditingKycRecord(null);
  };

  const handleKycEdit = (data: KYCData) => {
    setEditingKycRecord(data);
    setShowKycForm(true);
  };

  const handleKycView = (data: KYCData) => {
    setSelectedKycRecord(data);
    setShowKycDetail(true);
  };

  const handleKycDelete = (id: string) => {
    setKycData(prev => prev.filter(item => item.id !== id));
  };

  const handleKycStatusChange = (id: string, status: KYCData['status']) => {
    setKycData(prev => prev.map(item => 
      item.id === id ? { ...item, status, updatedAt: new Date() } : item
    ));
  };

  // Excel upload handlers
  const onDrop = async (acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const file = acceptedFiles[0];
      setFile(file);
      await parseExcelFile(file);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'text/csv': ['.csv'],
      'application/vnd.oasis.opendocument.spreadsheet': ['.ods']
    },
    multiple: false
  });

  const parseExcelFile = async (file: File) => {
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      console.log('Uploading file:', file.name);
      const response = await http.post<ApiResponse>('/api/upload/preview', formData);
      const data = response.data;
      
      console.log('API Response:', data);
      
      if (data.sheets && data.sheets.length > 0) {
        // Take the first sheet
        const sheet = data.sheets[0];
        const rows = sheet.previewRows;
        
        console.log('Sheet data:', sheet);
        console.log('Rows:', rows);
        
        // Generate column definitions
        const cols: ColDef[] = sheet.headers.map((header: string) => ({
          field: header,
          headerName: header,
          sortable: true,
          filter: true,
          resizable: true,
          editable: true,
          cellEditor: 'agTextCellEditor',
          flex: 1,
          minWidth: 100
        }));
        
        console.log('Column definitions:', cols);
        
        setColumnDefs(cols);
        setGridData(rows);
        message.success(`Loaded ${rows.length} rows from ${sheet.sheet}`);
      } else {
        console.error('No sheets found in response');
        message.error('No data found in Excel file');
      }
    } catch (error) {
      console.error('Error parsing file:', error);
      message.error('Failed to parse Excel file');
    } finally {
      setLoading(false);
    }
  };

  const onGridReady = (params: GridReadyEvent) => {
    console.log('Grid Ready!', params);
    setGridApi(params.api);
  };

  const onCellValueChanged = (params: CellValueChangedEvent) => {
    // Update the data when cell is edited
    const updatedData = [...gridData];
    const rowIndex = params.rowIndex;
    if (rowIndex !== null && rowIndex !== undefined) {
      updatedData[rowIndex] = params.data;
      setGridData(updatedData);
    }
  };

  const handleSave = async () => {
    if (!collectionName.trim()) {
      message.error('Please enter a collection name');
      return;
    }

    try {
      // First check if collection exists
      const checkResponse = await http.get<CollectionExistsResponse>(`/api/collections/${collectionName}/exists`);
      const exists = checkResponse.data.exists;
      
      if (exists) {
        Modal.confirm({
          title: 'Collection Already Exists',
          content: `Collection "${collectionName}" already exists. Do you want to overwrite it?`,
          onOk: () => saveToDatabase(),
          onCancel: () => {}
        });
      } else {
        saveToDatabase();
      }
    } catch (error) {
      console.error('Error checking collection:', error);
      // If check fails, proceed with save
      saveToDatabase();
    }
  };

  const saveToDatabase = async () => {
    try {
      await http.post('/api/collections/save', {
        collectionName,
        data: gridData
      });
      
      message.success(`Data saved successfully to collection "${collectionName}"`);
      setShowSaveModal(false);
      setCollectionName('');
    } catch (error) {
      console.error('Error saving data:', error);
      message.error('Failed to save data to database');
    }
  };

  const gridOptions: GridOptions = {
    defaultColDef: {
      sortable: true,
      filter: true,
      resizable: true,
      floatingFilter: true,
      minWidth: 100,
      flex: 1
    },
    pagination: true,
    paginationPageSize: 50,
    paginationPageSizeSelector: [25, 50, 100, 200],
    animateRows: true,
    onCellValueChanged: onCellValueChanged,
    getRowId: (params) => params.data._id || Math.random().toString()
  };

  const menuItems = [
    {
      key: 'dashboard',
      icon: <DashboardOutlined />,
      label: 'Dashboard',
    },
    {
      key: 'kyc',
      icon: <BankOutlined />,
      label: 'KYC Management',
    },
    {
      key: 'excel',
      icon: <FileExcelOutlined />,
      label: 'Excel Upload',
    },
  ];

  const renderDashboard = () => (
    <div style={{ padding: 24 }}>
      <Title level={2}>Bank KYC Management Dashboard</Title>
      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24, marginBottom: 24 }}>
        <Card>
          <Title level={4}>Total KYC Records</Title>
          <Text style={{ fontSize: 32, fontWeight: 'bold', color: '#1890ff' }}>
            {kycData.length}
          </Text>
        </Card>
        
        <Card>
          <Title level={4}>Pending Review</Title>
          <Text style={{ fontSize: 32, fontWeight: 'bold', color: '#faad14' }}>
            {kycData.filter(k => k.status === 'submitted').length}
          </Text>
        </Card>
        
        <Card>
          <Title level={4}>Approved</Title>
          <Text style={{ fontSize: 32, fontWeight: 'bold', color: '#52c41a' }}>
            {kycData.filter(k => k.status === 'approved').length}
          </Text>
        </Card>
        
        <Card>
          <Title level={4}>Rejected</Title>
          <Text style={{ fontSize: 32, fontWeight: 'bold', color: '#ff4d4f' }}>
            {kycData.filter(k => k.status === 'rejected').length}
          </Text>
        </Card>
      </div>

      <Card title="Recent KYC Activity" extra={
        <Button type="primary" icon={<UserAddOutlined />} onClick={() => setShowKycForm(true)}>
          New KYC
        </Button>
      }>
        <KYCDataGrid
          kycData={kycData.slice(0, 5)}
          onEdit={handleKycEdit}
          onView={handleKycView}
          onDelete={handleKycDelete}
          onStatusChange={handleKycStatusChange}
        />
      </Card>
    </div>
  );

  const renderKycManagement = () => (
    <div style={{ padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <Title level={2}>KYC Management</Title>
        <Button type="primary" icon={<UserAddOutlined />} onClick={() => setShowKycForm(true)}>
          New KYC Record
        </Button>
      </div>
      
      <KYCDataGrid
        kycData={kycData}
        onEdit={handleKycEdit}
        onView={handleKycView}
        onDelete={handleKycDelete}
        onStatusChange={handleKycStatusChange}
      />
    </div>
  );

  const renderExcelUpload = () => (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: 24 }}>
      <Title level={2}>Excel to MongoDB Converter</Title>
      
      {/* File Upload Section */}
      <Card title="Upload Excel File" style={{ marginBottom: 24 }}>
        <Space style={{ marginBottom: 16 }}>
          <Button onClick={() => {
            setGridData([
              { test: 'Manual Test 1', value: 100 },
              { test: 'Manual Test 2', value: 200 },
              { test: 'Manual Test 3', value: 300 }
            ]);
            setColumnDefs([
              { field: 'test', headerName: 'Test Column', sortable: true, filter: true, resizable: true },
              { field: 'value', headerName: 'Value', sortable: true, filter: true, resizable: true }
            ]);
          }}>
            Load Test Data
          </Button>
        </Space>
        <div
          {...getRootProps()}
          style={{
            border: '2px dashed #d9d9d9',
            borderRadius: 8,
            padding: 40,
            textAlign: 'center',
            cursor: 'pointer',
            backgroundColor: isDragActive ? '#f0f0f0' : '#fafafa'
          }}
        >
          <input {...getInputProps()} />
          {loading ? (
            <Text>Processing file...</Text>
          ) : file ? (
            <div>
              <Text strong>File: {file.name}</Text>
              <br />
              <Text>Click or drag to replace</Text>
            </div>
          ) : (
            <div>
              <Text>Drag and drop an Excel file here, or click to select</Text>
              <br />
              <Text type="secondary">Supports .xlsx, .xls, .csv, .ods</Text>
            </div>
          )}
        </div>
      </Card>

      {/* AG Grid Section */}
      <div style={{ marginTop: 16 }}>
        <Card 
          title={`Data Grid (${gridData.length} rows, ${columnDefs.length} columns)`}
          extra={
            <Space>
              <Button onClick={() => gridApi?.exportDataAsCsv()}>
                Export CSV
              </Button>
              <Button type="primary" onClick={() => setShowSaveModal(true)}>
                Save to MongoDB
              </Button>
            </Space>
          }
        >
          <div 
            className="ag-theme-alpine" 
            style={{ 
              height: 600,
              width: '100%',
              border: '2px solid #ccc',
              backgroundColor: 'white',
              minHeight: '600px',
              display: 'block',
              position: 'relative'
            }}
          >
            <AgGridReact
              columnDefs={columnDefs}
              rowData={gridData}
              gridOptions={gridOptions}
              onGridReady={onGridReady}
              loadingOverlayComponent="Loading..."
              noRowsOverlayComponent="No data available"
            />
          </div>
        </Card>
      </div>

      {/* Save Modal */}
      <Modal
        title="Save to MongoDB"
        open={showSaveModal}
        onOk={handleSave}
        onCancel={() => setShowSaveModal(false)}
        okText="Save"
        cancelText="Cancel"
      >
        <div style={{ marginBottom: 16 }}>
          <Text>Enter collection name:</Text>
        </div>
        <Input
          placeholder="e.g., users, products, sales_data"
          value={collectionName}
          onChange={(e) => setCollectionName(e.target.value)}
          onPressEnter={handleSave}
        />
        <div style={{ marginTop: 8 }}>
          <Text type="secondary">
            This will save {gridData.length} rows to the "{collectionName}" collection
          </Text>
        </div>
      </Modal>
    </div>
  );

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ background: '#fff', padding: '0 24px', borderBottom: '1px solid #f0f0f0' }}>
        <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <BankOutlined style={{ fontSize: 24, marginRight: 12, color: '#1890ff' }} />
          <Title level={3} style={{ margin: 0, color: '#1890ff' }}>Bank KYC System</Title>
        </div>
      </Header>
      
      <Layout>
        <Sider width={200} style={{ background: '#fff' }}>
          <Menu
            mode="inline"
            selectedKeys={[activeTab]}
            style={{ height: '100%', borderRight: 0 }}
            items={menuItems}
            onClick={({ key }) => setActiveTab(key)}
          />
        </Sider>
        
        <Content style={{ background: '#f5f5f5' }}>
          {activeTab === 'dashboard' && renderDashboard()}
          {activeTab === 'kyc' && renderKycManagement()}
          {activeTab === 'excel' && renderExcelUpload()}
        </Content>
      </Layout>

      {/* KYC Form Modal */}
      <Modal
        title="KYC Onboarding Form"
        open={showKycForm}
        onCancel={() => {
          setShowKycForm(false);
          setEditingKycRecord(null);
        }}
        width={1000}
        footer={null}
        destroyOnClose
      >
        <KYCFormComponent
          onSave={handleKycSave}
          onSubmit={handleKycSubmit}
          initialData={editingKycRecord || undefined}
        />
      </Modal>

      {/* KYC Detail Modal */}
      <KYCDetailView
        kycData={selectedKycRecord}
        visible={showKycDetail}
        onClose={() => setShowKycDetail(false)}
        onEdit={handleKycEdit}
      />
    </Layout>
  );
}

export default App;
