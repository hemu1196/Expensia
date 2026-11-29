/**
 * Expensia - Reports & Data Export Module
 * CSV Export, Genuine Excel SpreadsheetML Export & Printable Reports
 * Designed & Developed by Hemchandra.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ExpensiaReports = factory(root);
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  root = root || (typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));

  function escapeCSV(field) {
    if (field === null || field === undefined) return '';
    const str = String(field);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function downloadFile(content, fileName, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // --- CSV Export for Expenses ---
  function exportExpensesToCSV(expenses, fileName = 'expensia_expenses.csv') {
    const utils = root.ExpensiaUtils;
    const headers = [
      'ID',
      'Date',
      'Title',
      'Description',
      'Category',
      'Amount (INR)',
      'Payment Method',
      'Reference Number',
      'Reimbursable',
      'Notes'
    ];

    const rows = (expenses || []).map((e) => [
      e.id,
      e.date,
      e.title,
      e.description || '',
      e.category || 'Other',
      (e.amount || 0).toFixed(2),
      e.paymentMethod || 'Cash',
      e.referenceNumber || '',
      e.isReimbursable ? 'Yes' : 'No',
      e.notes || ''
    ]);

    const csvContent = [
      headers.map(escapeCSV).join(','),
      ...rows.map((row) => row.map(escapeCSV).join(','))
    ].join('\r\n');

    downloadFile(csvContent, fileName, 'text/csv;charset=utf-8;');
  }

  // --- CSV Export for Invoices ---
  function exportInvoicesToCSV(invoices, fileName = 'expensia_invoices.csv') {
    const headers = [
      'Invoice Number',
      'Type',
      'Customer / Prepared By',
      'Issue Date',
      'Due Date',
      'Status',
      'Subtotal (INR)',
      'Tax (INR)',
      'Grand Total (INR)',
      'Amount Paid (INR)',
      'Balance Due (INR)'
    ];

    const rows = (invoices || []).map((inv) => [
      inv.invoiceNumber || inv.statementNumber || '',
      inv.type || 'Customer',
      inv.customerName || inv.preparedBy || '',
      inv.issueDate || inv.generatedDateISO || '',
      inv.dueDate || '',
      inv.status || 'Finalized',
      (inv.subtotal || 0).toFixed(2),
      (inv.taxAmount || 0).toFixed(2),
      (inv.grandTotal || 0).toFixed(2),
      (inv.amountPaid || 0).toFixed(2),
      (inv.balanceDue || 0).toFixed(2)
    ]);

    const csvContent = [
      headers.map(escapeCSV).join(','),
      ...rows.map((row) => row.map(escapeCSV).join(','))
    ].join('\r\n');

    downloadFile(csvContent, fileName, 'text/csv;charset=utf-8;');
  }

  // --- Genuine Excel SpreadsheetML (.xml / .xls) Export ---
  function exportExpensesToExcel(expenses, fileName = 'expensia_expenses.xls') {
    const utils = root.ExpensiaUtils;

    function escapeXml(unsafe) {
      if (unsafe === null || unsafe === undefined) return '';
      return String(unsafe)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
    }

    const xmlRows = (expenses || []).map((e) => `
      <Row>
        <Cell><Data ss:Type="String">${escapeXml(e.date)}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(e.title)}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(e.category)}</Data></Cell>
        <Cell ss:StyleID="CurrencyStyle"><Data ss:Type="Number">${(e.amount || 0).toFixed(2)}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(e.paymentMethod)}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(e.referenceNumber || '')}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(e.description || '')}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(e.notes || '')}</Data></Cell>
      </Row>
    `).join('');

    const excelXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    <Style ss:ID="HeaderStyle">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Center"/>
    </Style>
    <Style ss:ID="CurrencyStyle">
      <NumberFormat ss:Format="#,##0.00"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="Expenses">
    <Table>
      <Column ss:Width="85"/>
      <Column ss:Width="180"/>
      <Column ss:Width="120"/>
      <Column ss:Width="100"/>
      <Column ss:Width="110"/>
      <Column ss:Width="110"/>
      <Column ss:Width="180"/>
      <Column ss:Width="180"/>
      <Row ss:StyleID="HeaderStyle">
        <Cell><Data ss:Type="String">Date</Data></Cell>
        <Cell><Data ss:Type="String">Title</Data></Cell>
        <Cell><Data ss:Type="String">Category</Data></Cell>
        <Cell><Data ss:Type="String">Amount (INR)</Data></Cell>
        <Cell><Data ss:Type="String">Payment Method</Data></Cell>
        <Cell><Data ss:Type="String">Reference</Data></Cell>
        <Cell><Data ss:Type="String">Description</Data></Cell>
        <Cell><Data ss:Type="String">Notes</Data></Cell>
      </Row>
      ${xmlRows}
    </Table>
  </Worksheet>
</Workbook>`;

    downloadFile(excelXml, fileName, 'application/vnd.ms-excel;charset=utf-8;');
  }

  return {
    exportExpensesToCSV,
    exportInvoicesToCSV,
    exportExpensesToExcel
  };
});
