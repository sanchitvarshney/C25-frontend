import { useState, useEffect } from "react";
import { useToast } from "../../../hooks/useToast.js";
import { Input, Row, Space } from "antd";
import MyDataTable from "../../../Components/MyDataTable";
import { v4 } from "uuid";
import MyDatePicker from "../../../Components/MyDatePicker";
import { imsAxios } from "../../../axiosInterceptor";
import MySelect from "../../../Components/MySelect";
import MyAsyncSelect from "../../../Components/MyAsyncSelect";
import ToolTipEllipses from "../../../Components/ToolTipEllipses";
import { CommonIcons } from "../../../Components/TableActions.jsx/TableActions";
import { downloadCSV } from "../../../Components/exportToCSV";
import MyButton from "../../../Components/MyButton";
import Field from "../../../Components/Field.jsx";
import useApi from "../../../hooks/useApi.ts";
import { getVendorOptions } from "../../../api/general.ts";
import { convertSelectOptions, downloadFromLink } from "../../../utils/general.ts";
import { GridActionsCellItem } from "@mui/x-data-grid";
import { downloadAttachement } from "../../../api/store/material-in";

const wiseOptions = [
  { text: "Date Wise", value: "M" },
  { text: "Vendor Wise", value: "VENDOR" },
  { text: "FG MIN Wise", value: "MIN" },
];

const vendorTypeOptions = [
  { text: "Vendor", value: "v01" },
  { text: "Sales Return", value: "s01" },
  { text: "Other", value: "o01" },
];

const FgTransactionIn = () => {
  const { showToast } = useToast();
  const [wise, setWise] = useState("M");
  const [vendorType, setVendorType] = useState("v01");
  const [searchInput, setSearchInput] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isValid, setIsValid] = useState(false);
  const [asyncOptions, setAsyncOptions] = useState([]);
  const { executeFun, loading: loading1 } = useApi();

  const getVendorOption = async (search) => {
    const response = await executeFun(() => getVendorOptions(search), "select");
    let arr = [];
    if (response?.success) {
      arr = convertSelectOptions(response.data);
    }
    setAsyncOptions(arr);
  };

  const getRows = async () => {
    const data =
      typeof searchInput === "object"
        ? searchInput?.value
        : String(searchInput ?? "").trim();
    if (!wise || !data) {
      setIsValid(true);
      return;
    }
    setIsValid(false);
    setLoading("fetch");
    const response = await imsAxios.get(
      `/fgMIN/fgTransactionIn?data=${encodeURIComponent(data)}&type=${wise}&vendor_type=${vendorType}`,
    );
    setLoading(false);
    if (response.success) {
      const arr = (response.data ?? []).map((row, index) => ({
        index: index + 1,
        id: v4(),
        ...row,
      }));
      setRows(arr);
    } else {
      showToast(response.message?.msg || response.message, "error");
      setRows([]);
    }
  };

  const handleDownloadAttachement = async (transactionId) => {
    const response = await executeFun(
      () => downloadAttachement(transactionId),
      "download",
    );
    if (response?.success) {
      downloadFromLink(response.data.url);
    }
  };

  const columns = [
    {
      field: "actions",
      headerName: "",
      type: "actions",
      width: 30,
      getActions: ({ row }) => [
        <GridActionsCellItem
          key="download-attachment"
          showInMenu
          onClick={() => handleDownloadAttachement(row.TRANSACTION)}
          disabled={row.invoiceStatus == false}
          label="Download Attachement"
        />,
      ],
    },
    { headerName: "Sr. No", field: "index", width: 80 },
    {
      headerName: "Date",
      field: "DATE",
      width: 150,
      renderCell: ({ row }) => <ToolTipEllipses text={row.DATE} />,
    },
    { headerName: "Transaction Type", field: "TYPE", width: 120 },
    { headerName: "SKU", field: "PART", width: 120 },
    {
      headerName: "Product",
      field: "COMPONENT",
      minWidth: 250,
      flex: 1,
      renderCell: ({ row }) => <ToolTipEllipses text={row.COMPONENT} />,
    },
    { headerName: "In Location", field: "LOCATION", width: 150 },
    { headerName: "Rate", field: "RATE", width: 100 },
    { headerName: "Currency", field: "CURRENCY", width: 100 },
    { headerName: "In Qty", field: "INQTY", width: 120 },
    { headerName: "UoM", field: "UNIT", width: 80 },
    {
      headerName: "Vendor",
      field: "VENDOR",
      width: 300,
      renderCell: ({ row }) => <ToolTipEllipses text={row.VENDOR} />,
    },
    {
      headerName: "Doc Id",
      field: "INVOICENUMBER",
      width: 150,
      renderCell: ({ row }) => <ToolTipEllipses text={row.INVOICENUMBER} />,
    },
    { headerName: "HSN Code", field: "HSNCODE", width: 150 },
    { headerName: "FG MIN Id", field: "TRANSACTION", width: 160 },
    { headerName: "Document Date", field: "DOC_DATE", width: 150 },
    { headerName: "Cost Center", field: "COSTCENTER", width: 150 },
    { headerName: "Created By", field: "ISSUEBY", width: 120 },
  ];

  const handleDownloadCSV = () => {
    downloadCSV(rows, columns, "FG MIN Register Report");
  };

  useEffect(() => {
    setSearchInput("");
    setRows([]);
  }, [wise]);

  return (
    <div style={{ height: "calc(100vh - 140px)", padding: "10px" }}>
      <Row justify="space-between">
        <Space>
          <div style={{ width: 150 }}>
            <MySelect
              options={vendorTypeOptions}
              onChange={(e) => {
                setVendorType(e);
                setRows([]);
              }}
              value={vendorType}
            />
          </div>
          <div style={{ width: 150 }}>
            <MySelect
              options={wiseOptions}
              onChange={(e) => {
                setIsValid(false);
                setWise(e);
              }}
              value={wise}
            />
          </div>
          <div style={{ width: 300 }}>
            {wise === "M" && (
              <MyDatePicker
                size="default"
                setDateRange={setSearchInput}
                dateRange={searchInput}
                value={searchInput}
                showError={isValid}
              />
            )}
            {wise === "VENDOR" && (
              <MyAsyncSelect
                value={searchInput}
                loadOptions={getVendorOption}
                onChange={setSearchInput}
                optionsState={asyncOptions}
                loading={loading1("select")}
                labelInValue
                showError={isValid}
                message="Please select a Vendor"
              />
            )}
            {wise === "MIN" && (
              <Field
                attr="required | Please enter FG MIN Id"
                value={String(searchInput ?? "").trim()}
                showValidation={isValid}
              >
                <Input
                  value={searchInput}
                  placeholder="Enter FG MIN Id"
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </Field>
            )}
          </div>
          <MyButton
            variant="search"
            onClick={getRows}
            type="primary"
            loading={loading === "fetch"}
          >
            Fetch
          </MyButton>
        </Space>
        <Space>
          <CommonIcons
            tooltip="Download Report"
            onClick={handleDownloadCSV}
            action="downloadButton"
            disabled={!rows.length}
          />
        </Space>
      </Row>
      <div style={{ height: "calc(100% - 20px)", marginTop: 10 }}>
        <MyDataTable
          loading={loading === "fetch" || loading1("download")}
          rows={rows}
          columns={columns}
        />
      </div>
    </div>
  );
};

export default FgTransactionIn;
