import { useState, useEffect } from 'react';
import axios from 'axios';
import { useDropzone } from 'react-dropzone';
import { Button, Input, Typography, Space, message, Card, Modal } from 'antd';
import './App.css';
import { AgGridReact } from 'ag-grid-react';
import type { ColDef, GridOptions, GridReadyEvent } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-alpine.css';
import 'ag-grid-community/styles/agGridAlpineFont.css';

const { Title, Text } = Typography;

const API_BASE: string = (import.meta as any).env?.VITE_API_BASE || 'http://localhost:8080';
const http = axios.create({ baseURL: API_BASE });

function App() {
  const [file, setFile] = useState<File | null>(null);
  const [gridData, setGridData] = useState<any[]>([
    { test: 'Test Data 1' },
    { test: 'Test Data 2' }
  ]);
  const [columnDefs, setColumnDefs] = useState<ColDef[]>([
    { field: 'test', headerName: 'Test Column', sortable: true, filter: true, resizable: true }
  ]);
  const [loading, setLoading] = useState(false);
  const [collectionName, setCollectionName] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [gridApi, setGridApi] = useState<any>(null);

  // Debug effect to log data changes
  useEffect(() => {
    console.log('Grid data changed:', gridData);
    console.log('Column definitions changed:', columnDefs);
  }, [gridData, columnDefs]);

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
      const response = await http.post('/api/upload/preview', formData);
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

  const onCellValueChanged = (params: any) => {
    // Update the data when cell is edited
    const updatedData = [...gridData];
    const rowIndex = params.rowIndex;
    updatedData[rowIndex] = params.data;
    setGridData(updatedData);
  };

  const handleSave = async () => {
    if (!collectionName.trim()) {
      message.error('Please enter a collection name');
      return;
    }

    try {
      // First check if collection exists
      const checkResponse = await http.get(`/api/collections/${collectionName}/exists`);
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

  return (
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
           <Button onClick={() => {
             const fallback = document.getElementById('grid-fallback');
             if (fallback) {
               fallback.style.display = fallback.style.display === 'none' ? 'flex' : 'none';
             }
           }}>
             Toggle Fallback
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
         <div style={{ background: '#f0f0f0', padding: 8, marginBottom: 8, borderRadius: 4 }}>
           Debug: gridData.length = {gridData.length}, columnDefs.length = {columnDefs.length}
         </div>
         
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
             {/* Fallback if grid doesn't render */}
             <div style={{ 
               position: 'absolute', 
               top: 0, 
               left: 0, 
               right: 0, 
               bottom: 0, 
               backgroundColor: 'rgba(255,255,255,0.9)',
               display: 'none',
               alignItems: 'center',
               justifyContent: 'center',
               zIndex: 1000
             }} id="grid-fallback">
               <div style={{ textAlign: 'center' }}>
                 <h3>AG Grid Fallback</h3>
                 <p>Grid data: {JSON.stringify(gridData.slice(0, 2))}</p>
                 <p>Columns: {JSON.stringify(columnDefs)}</p>
               </div>
             </div>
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
}

export default App;
