import React, { useState } from 'react';
import { toast } from 'react-toastify';
import MainLayout from '../../components/Layout/MainLayout';
import api from '../../config/api';

const UploadOfficeBearers = () => {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);

  const handleFileChange = (e) => {
    setFile(e.target.files[0] || null);
    setResult(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!file) {
      toast.error('Please select an Excel (.xlsx) file first.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      setUploading(true);
      setResult(null);

      const response = await api.post('/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setResult(response.data);
      toast.success(response.data.message || 'Upload successful');
    } catch (error) {
      const status = error.response?.status;
      const data = error.response?.data;

      if (status === 400 && data) {
        // Validation / missing columns / DB-type errors
        toast.error(data.message || 'Validation failed');
        setResult(data);
      } else if (status === 500) {
        toast.error(data?.message || 'Server error while processing Excel file.');
      } else {
        toast.error('Upload failed. Please try again.');
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-text-dark">Upload Office Bearers</h1>
          <p className="text-gray-600 mt-1">
            Upload an Excel (.xlsx) file to create office bearers in bulk.
          </p>
        </div>

        <div className="card max-w-xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="form-label">Excel File (.xlsx) *</label>
              <input
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleFileChange}
                className="form-input"
              />
              <p className="text-xs text-gray-500 mt-1">
                Required columns: full_name_english, full_name_marathi, email, phone, gender,
                mobile_number, address, birth_date, religion, category (and optional fields as
                needed).
              </p>
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={uploading}
            >
              {uploading ? 'Uploading...' : 'Upload & Process'}
            </button>
          </form>
        </div>

        {result && (
          <div className="card">
            <h2 className="text-lg font-semibold mb-2">Upload Result</h2>
            {result.message && (
              <p className="mb-2 text-gray-700">{result.message}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              {'totalRows' in result && (
                <div>
                  <div className="text-sm text-gray-500">Total Rows</div>
                  <div className="text-xl font-semibold">{result.totalRows}</div>
                </div>
              )}
              {'inserted' in result && (
                <div>
                  <div className="text-sm text-gray-500">Inserted</div>
                  <div className="text-xl font-semibold text-green-600">
                    {result.inserted}
                  </div>
                </div>
              )}
              {'skipped' in result && (
                <div>
                  <div className="text-sm text-gray-500">Skipped</div>
                  <div className="text-xl font-semibold text-red-600">
                    {result.skipped}
                  </div>
                </div>
              )}
            </div>

            {Array.isArray(result.missingColumns) && result.missingColumns.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-red-600">Missing Columns</h3>
                <ul className="list-disc list-inside text-sm text-gray-700">
                  {result.missingColumns.map((col) => (
                    <li key={col}>{col}</li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(result.errors) && result.errors.length > 0 && (
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-red-600">Validation Errors</h3>
                <ul className="list-disc list-inside text-sm text-gray-700 max-h-48 overflow-y-auto">
                  {result.errors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.error && !result.errors && (
              <div className="text-sm text-red-600">
                {result.error}
              </div>
            )}
          </div>
        )}
      </div>
    </MainLayout>
  );
};

export default UploadOfficeBearers;

