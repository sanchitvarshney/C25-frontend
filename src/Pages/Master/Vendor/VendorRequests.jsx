import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  Col,
  Input,
  Modal,
  Row,
  Segmented,
  Space,
  Tag,
  Tooltip,
  Typography as AntTypography,
} from "antd";
import {
  ReloadOutlined,
  SearchOutlined,
  ArrowRightOutlined,
  CloseOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
} from "@ant-design/icons";
import { Box, Typography } from "@mui/material";
import Pagination from "@mui/material/Pagination";
import {
  gridPageCountSelector,
  gridPageSelector,
  gridRowCountSelector,
  useGridApiContext,
  useGridSelector,
} from "@mui/x-data-grid";
import dayjs from "dayjs";
import MyDataTable from "../../../Components/MyDataTable.jsx";
import { CommonIcons } from "../../../Components/TableActions.jsx/TableActions.jsx";
import { downloadCSV } from "../../../Components/exportToCSV.jsx";
import { imsAxios } from "../../../axiosInterceptor";
import { useToast } from "../../../hooks/useToast.js";
import "./VendorRequests.css";

// Colour of the active status tab.
const TAB_COLOR = {
  PENDING: "#d48806",
  APPROVED: "#389e0d",
  REJECTED: "#cf1322",
  ALL: "#0f766e",
};

const STATUS_META = {
  PENDING: { color: "gold", icon: <ClockCircleOutlined />, label: "Pending" },
  APPROVED: {
    color: "green",
    icon: <CheckCircleOutlined />,
    label: "Approved",
  },
  REJECTED: { color: "red", icon: <CloseCircleOutlined />, label: "Rejected" },
};

const SOURCE_LABEL = {
  GOOGLE_SHEET: "Google Form",
};

const DEFAULT_LIMIT = 20;

// Same look as MyDataTable's footer, but the total comes from the server
// (MyDataTable's default footer counts only the rows on the current page).
const ServerPagination = () => {
  const apiRef = useGridApiContext();
  const page = useGridSelector(apiRef, gridPageSelector);
  const pageCount = useGridSelector(apiRef, gridPageCountSelector);
  const total = useGridSelector(apiRef, gridRowCountSelector);

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        px: 2,
      }}
    >
      <Typography
        variant="body2"
        sx={{ color: "text.secondary", fontWeight: 500 }}
      >
        Total: {total} {total === 1 ? "request" : "requests"}
      </Typography>
      <Pagination
        count={pageCount}
        page={page + 1}
        onChange={(_, value) => apiRef.current.setPage(value - 1)}
        shape="rounded"
        sx={{
          "& .MuiPaginationItem-root.Mui-selected": {
            backgroundColor: "#0f766e",
            color: "#fff",
          },
        }}
      />
    </Box>
  );
};

const VendorRequests = () => {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();
  const [rejectRow, setRejectRow] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [status, setStatus] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [counts, setCounts] = useState({
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
  });
  // page is 1-based here (API); the grid uses 0-based pages.
  const [pagination, setPagination] = useState({
    page: 1,
    limit: DEFAULT_LIMIT,
    total: 0,
  });

  const fetchRequests = useCallback(
    async (page = 1, limit = DEFAULT_LIMIT) => {
      setLoading(true);
      try {
        const params = { page, limit };
        if (status && status !== "ALL") params.status = status;
        if (appliedSearch) params.search = appliedSearch;
        const res = await imsAxios.get("/vendor/vendor-requests", { params });
        if (res?.success) {
          const data = res.data || [];
          const pageNo = res.pagination?.page ?? page;
          const pageLimit = res.pagination?.limit ?? limit;
          setRows(
            data.map((row, i) => ({
              ...row,
              id: row.registration_id,
              index: (pageNo - 1) * pageLimit + i + 1,
              source_label: SOURCE_LABEL[row.source] || row.source,
              submitted_on: row.submitted_at
                ? dayjs(row.submitted_at).format("DD-MM-YYYY hh:mm A")
                : "--",
            })),
          );
          setCounts((prev) => ({ ...prev, ...(res.counts || {}) }));
          setPagination({
            page: pageNo,
            limit: pageLimit,
            total: res.pagination?.total ?? data.length,
          });
        } else {
          setRows([]);
        }
      } finally {
        setLoading(false);
      }
    },
    [status, appliedSearch],
  );

  useEffect(() => {
    fetchRequests(1, pagination.limit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, appliedSearch]);

  const totalAll =
    (counts.PENDING || 0) + (counts.APPROVED || 0) + (counts.REJECTED || 0);

  const statusOptions = [
    { value: "PENDING", label: `Pending (${counts.PENDING || 0})` },
    { value: "APPROVED", label: `Approved (${counts.APPROVED || 0})` },
    { value: "REJECTED", label: `Rejected (${counts.REJECTED || 0})` },
    { value: "ALL", label: `All (${totalAll})` },
  ];

  const openReject = (row) => {
    setRejectReason("");
    setRejectRow(row);
  };

  const handleReject = async () => {
    if (!rejectRow) return;
    setRejecting(true);
    try {
      const res = await imsAxios.post(
        `/vendor/vendor-requests/${encodeURIComponent(
          rejectRow.registration_id,
        )}/reject`,
        { rejection_reason: rejectReason.trim() },
      );
      if (res?.success) {
        showToast(res?.message || "Vendor request rejected", "success");
        setRejectRow(null);
        // Stay on the same page unless it was the last row on it.
        const page =
          rows.length === 1 && pagination.page > 1
            ? pagination.page - 1
            : pagination.page;
        fetchRequests(page, pagination.limit);
      } else if (res?.message) {
        showToast(res.message, "error");
      }
    } finally {
      setRejecting(false);
    }
  };

  const handleProcess = (row) => {
    navigate(
      `/create-vendor?registration_id=${encodeURIComponent(row.registration_id)}`,
    );
  };

  // Cells wrap instead of truncating; row height grows to fit (getRowHeight="auto").
  const cellText = (main, sub, mono = false) => (
    <div
      style={{
        lineHeight: 1.35,
        whiteSpace: "normal",
        wordBreak: "break-word",
        fontFamily: mono ? "monospace" : undefined,
      }}
    >
      <div>{main || "--"}</div>
      {sub !== undefined && (
        <div style={{ fontSize: "0.75rem", color: "#8c8c8c" }}>
          {sub || "--"}
        </div>
      )}
    </div>
  );

  const columns = [
    { field: "index", headerName: "#", width: 50, sortable: false },
    {
      field: "registration_id",
      headerName: "Request ID",
      width: 140,
      renderCell: ({ row }) => cellText(row.registration_id),
    },
    {
      field: "company_name",
      headerName: "Company Name",
      flex: 2,
      minWidth: 180,
      renderCell: ({ row }) =>
        cellText(<span style={{ fontWeight: 500 }}>{row.company_name}</span>),
    },
    {
      field: "contact_person_name",
      headerName: "Contact Person",
      flex: 1,
      minWidth: 110,
      renderCell: ({ row }) => cellText(row.contact_person_name),
    },
    {
      field: "gst_no",
      headerName: "GSTIN / PAN",
      width: 155,
      renderCell: ({ row }) => cellText(row.gst_no, row.pan_number, true),
    },
    {
      field: "city",
      headerName: "City / State",
      flex: 1.2,
      minWidth: 130,
      renderCell: ({ row }) => cellText(row.city, row.state_ut),
    },
    {
      field: "submitted_on",
      headerName: "Submitted / Source",
      width: 140,
      renderCell: ({ row }) => cellText(row.submitted_on, row.source_label),
    },
    {
      field: "status",
      headerName: "Status",
      width: 110,
      renderCell: ({ row }) => {
        const meta = STATUS_META[row.status] || {
          color: "default",
          label: row.status,
        };
        return (
          <Tag color={meta.color} icon={meta.icon}>
            {meta.label}
          </Tag>
        );
      },
    },
    {
      field: "actions",
      headerName: "Action",
      width: 100,
      align: "center",
      headerAlign: "center",
      sortable: false,
      filterable: false,
      renderCell: ({ row }) => (
        <Space size={8}>
          <Tooltip title="Reject">
            <Button
              danger
              shape="circle"
              size="small"
              aria-label="Reject"
              icon={<CloseOutlined />}
              disabled={row.status !== "PENDING"}
              onClick={() => openReject(row)}
            />
          </Tooltip>
          <Tooltip title="Process">
            <Button
              type="primary"
              shape="circle"
              size="small"
              aria-label="Process"
              icon={<ArrowRightOutlined />}
              disabled={row.status !== "PENDING"}
              onClick={() => handleProcess(row)}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  // CSV keeps every value in its own column.
  const exportColumns = [
    { field: "index", headerName: "#" },
    { field: "registration_id", headerName: "Request ID" },
    { field: "company_name", headerName: "Company Name" },
    { field: "contact_person_name", headerName: "Contact Person" },
    { field: "gst_no", headerName: "GSTIN" },
    { field: "pan_number", headerName: "PAN No." },
    { field: "city", headerName: "City" },
    { field: "state_ut", headerName: "State" },
    { field: "source_label", headerName: "Source" },
    { field: "submitted_on", headerName: "Submitted On" },
    { field: "status", headerName: "Status" },
  ];

  return (
    <div
      style={{
        height: "calc(100vh - 115px)",
        padding: 10,
        "--vr-main": TAB_COLOR[status] || TAB_COLOR.ALL,
      }}
    >
      <Row gutter={[12, 12]} align="middle" justify="space-between">
        <Col>
          <Segmented
            className="vendor-request-tabs"
            options={statusOptions}
            value={status}
            onChange={(v) => setStatus(v)}
          />
        </Col>
        <Col>
          <Row gutter={8} align="middle" wrap={false}>
            <Col>
              <Input.Search
                className="vendor-request-search"
                allowClear
                placeholder="Search company, GSTIN, PAN"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (!e.target.value) setAppliedSearch("");
                }}
                onSearch={(v) => setAppliedSearch((v || "").trim())}
                enterButton={
                  <>
                    <SearchOutlined /> Search
                  </>
                }
                style={{ width: 340 }}
              />
            </Col>
            <Col>
              <Button
                icon={<ReloadOutlined />}
                loading={loading}
                onClick={() => fetchRequests(pagination.page, pagination.limit)}
              />
            </Col>
            <Col>
              <CommonIcons
                action="downloadButton"
                onClick={() =>
                  downloadCSV(rows, exportColumns, "Vendor Requests")
                }
              />
            </Col>
          </Row>
        </Col>
      </Row>
      <div style={{ height: "calc(100% - 44px)", marginTop: 10 }}>
        <MyDataTable
          loading={loading}
          data={rows}
          columns={columns}
          getRowHeight={() => "auto"}
          paginationMode="server"
          rowCount={pagination.total}
          page={pagination.page - 1}
          pageSize={pagination.limit}
          onPageChange={(newPage) =>
            fetchRequests(newPage + 1, pagination.limit)
          }
          components={{ Pagination: ServerPagination }}
        />
      </div>
      <Modal
        title="Reject Vendor Request"
        open={!!rejectRow}
        onOk={handleReject}
        onCancel={() => !rejecting && setRejectRow(null)}
        okText="Reject"
        okButtonProps={{ danger: true }}
        confirmLoading={rejecting}
        destroyOnClose
      >
        <p style={{ marginBottom: 8 }}>
          Are you sure you want to reject{" "}
          <AntTypography.Text strong>
            {rejectRow?.company_name}
          </AntTypography.Text>{" "}
          (
          <AntTypography.Text code>
            {rejectRow?.registration_id}
          </AntTypography.Text>
          )?
        </p>
        <Input.TextArea
          rows={3}
          maxLength={500}
          showCount
          placeholder="Reason for rejection (optional)"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
      </Modal>
    </div>
  );
};

export default VendorRequests;
