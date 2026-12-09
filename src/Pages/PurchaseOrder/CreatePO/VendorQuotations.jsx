import { useMemo, useState } from "react";
import {
  Button,
  Card,
  Col,
  Empty,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
} from "antd";
import {
  DeleteOutlined,
  PlusOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { imsAxios } from "../../../axiosInterceptor";
import { getVendorOptions } from "../../../api/general.ts";
import { useToast } from "../../../hooks/useToast.js";

const MAX_EXTRA_VENDORS = 2;

const componentLabel = (row) =>
  row?.component?.label ?? row?.component?.text ?? row?.component ?? "";

const formatAmount = (n) =>
  Number(n || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/**
 * Without-BOM PR, step 3: the header vendor (rates from the components tab) plus
 * up to two more vendors, each with a rate per line and a quotation attachment.
 */
export default function VendorQuotations({
  rows,
  headerVendor,
  billCode,
  loading,
  onBack,
  onSubmit,
}) {
  const { showToast } = useToast();
  const [headerFile, setHeaderFile] = useState(null);
  const [headerRemark, setHeaderRemark] = useState("");
  const [extraVendors, setExtraVendors] = useState([]);
  const [vendorOptions, setVendorOptions] = useState([]);
  const [searching, setSearching] = useState(false);

  const lines = useMemo(
    () =>
      (rows || []).map((r, i) => ({
        key: r.id ?? i,
        index: i,
        label: componentLabel(r),
        qty: Number(r.qty) || 0,
        unit: r.unit,
        headerRate: Number(r.rate) || 0,
      })),
    [rows],
  );

  const updateVendor = (uid, patch) =>
    setExtraVendors((prev) =>
      prev.map((v) => (v.uid === uid ? { ...v, ...patch } : v)),
    );

  const addVendor = () => {
    if (extraVendors.length >= MAX_EXTRA_VENDORS) return;
    setExtraVendors((prev) => [
      ...prev,
      {
        uid: `${Date.now()}-${prev.length}`,
        vendor: null,
        branches: [],
        branch: null,
        address: "",
        gsttype: "",
        rates: lines.map(() => null),
        file: null,
        remark: "",
      },
    ]);
  };

  const searchVendors = async (search) => {
    if (!search || search.length < 2) return;
    setSearching(true);
    try {
      const response = await getVendorOptions(search);
      setVendorOptions(
        response?.success
          ? (response.data || []).map((d) => ({ label: d.text, value: d.id }))
          : [],
      );
    } finally {
      setSearching(false);
    }
  };

  const loadAddress = async (vendorCode, branchCode) => {
    const response = await imsAxios.post("/backend/vendorAddress", {
      vendorcode: vendorCode,
      branchcode: branchCode,
    });
    const state = response?.data?.state ?? "";
    return {
      address: (response?.data?.address || "").replaceAll("<br>", "\n"),
      gsttype: billCode && state && String(billCode) === String(state) ? "L" : "I",
    };
  };

  const onVendorSelect = async (uid, option) => {
    updateVendor(uid, {
      vendor: option,
      branches: [],
      branch: null,
      address: "",
      gsttype: "",
    });
    const response = await imsAxios.post("/backend/vendorBranchList", {
      vendorcode: option.value,
    });
    const branches = response?.success
      ? (response.data || []).map((d) => ({ label: d.text, value: d.id }))
      : [];
    const first = branches[0]?.value ?? null;
    const addr = first ? await loadAddress(option.value, first) : {};
    updateVendor(uid, { branches, branch: first, ...addr });
  };

  const onBranchSelect = async (uid, vendorCode, branch) => {
    updateVendor(uid, { branch });
    const addr = await loadAddress(vendorCode, branch);
    updateVendor(uid, addr);
  };

  const vendorTotal = (rates) =>
    lines.reduce((sum, l, i) => sum + l.qty * (Number(rates[i]) || 0), 0);

  const allTotals = [
    lines.reduce((s, l) => s + l.qty * l.headerRate, 0),
    ...extraVendors.map((v) => vendorTotal(v.rates)),
  ];
  const lowest = Math.min(...allTotals.filter((t) => t > 0));

  const columns = [
    { title: "#", width: 50, render: (_, l) => l.index + 1 },
    { title: "Component", dataIndex: "label", ellipsis: true },
    {
      title: "Qty",
      width: 100,
      render: (_, l) => `${l.qty} ${l.unit && l.unit !== "--" ? l.unit : ""}`,
    },
    {
      title: headerVendor.vendor_name || "Vendor 1",
      width: 170,
      render: (_, l) => formatAmount(l.headerRate),
    },
    ...extraVendors.map((v, vi) => ({
      title: v.vendor?.label || `Vendor ${vi + 2}`,
      width: 170,
      render: (_, l) => (
        <InputNumber
          min={0}
          style={{ width: "100%" }}
          value={v.rates[l.index]}
          placeholder="Rate"
          onChange={(val) =>
            updateVendor(v.uid, {
              rates: v.rates.map((r, i) => (i === l.index ? val : r)),
            })
          }
        />
      ),
    })),
  ];

  const handleSubmit = () => {
    if (!lines.length) return showToast("Please add components first", "error");
    if (!headerFile)
      return showToast(
        `Please attach the quotation of ${headerVendor.vendor_name || "vendor 1"}`,
        "error",
      );
    for (let i = 0; i < extraVendors.length; i++) {
      const v = extraVendors[i];
      const name = v.vendor?.label || `Vendor ${i + 2}`;
      if (!v.vendor || !v.branch)
        return showToast(`${name}: please select vendor and branch`, "error");
      if (v.rates.some((r) => !(Number(r) > 0)))
        return showToast(`${name}: please enter a rate for every item`, "error");
      if (!v.file)
        return showToast(`${name}: please attach the quotation`, "error");
    }

    const vendors = [
      {
        vendor_code: headerVendor.vendor_code,
        vendor_name: headerVendor.vendor_name,
        vendor_branch: headerVendor.vendor_branch,
        vendor_address: headerVendor.vendor_address,
        gsttype: headerVendor.gsttype,
        rates: lines.map((l) => l.headerRate),
        remark: headerRemark,
      },
      ...extraVendors.map((v) => ({
        vendor_code: v.vendor.value,
        vendor_name: v.vendor.label,
        vendor_branch: v.branch,
        vendor_address: v.address,
        gsttype: v.gsttype || "I",
        rates: v.rates.map((r) => Number(r)),
        remark: v.remark,
      })),
    ];
    const files = [headerFile, ...extraVendors.map((v) => v.file)];
    onSubmit(vendors, files);
  };

  const fileInput = (file, setFile) => (
    <Upload
      maxCount={1}
      beforeUpload={(f) => {
        setFile(f);
        return false;
      }}
      onRemove={() => setFile(null)}
      fileList={file ? [{ uid: "1", name: file.name, status: "done" }] : []}
    >
      <Button icon={<UploadOutlined />}>Attach quotation</Button>
    </Upload>
  );

  return (
    <div style={{ height: "100%", overflowY: "auto", padding: "0 12px 80px" }}>
      <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
        Without BOM: add up to {MAX_EXTRA_VENDORS} more vendors with their rates
        and quotation. The comparison and every quotation go to the approver by
        mail. Once the approver picks a vendor, the PR is created for that vendor
        and shows in Requested PR for normal approval.
      </Typography.Paragraph>

      <Row gutter={[12, 12]}>
        <Col xs={24} lg={8}>
          <Card
            size="small"
            title={
              <Space>
                {headerVendor.vendor_name || "Vendor 1"}
                <Tag>Vendor 1</Tag>
              </Space>
            }
          >
            <Typography.Text type="secondary">Branch: </Typography.Text>
            {headerVendor.vendor_branch_label || "--"}
            <br />
            <Typography.Text type="secondary">GST: </Typography.Text>
            {headerVendor.gsttype === "L" ? "Local" : "Inter-state"}
            <div style={{ margin: "8px 0" }}>
              {fileInput(headerFile, setHeaderFile)}
            </div>
            <Input.TextArea
              rows={2}
              placeholder="Remark (optional)"
              value={headerRemark}
              onChange={(e) => setHeaderRemark(e.target.value)}
            />
          </Card>
        </Col>

        {extraVendors.map((v, vi) => (
          <Col xs={24} lg={8} key={v.uid}>
            <Card
              size="small"
              title={<Tag>Vendor {vi + 2}</Tag>}
              extra={
                <Button
                  size="small"
                  danger
                  type="text"
                  icon={<DeleteOutlined />}
                  onClick={() =>
                    setExtraVendors((prev) =>
                      prev.filter((x) => x.uid !== v.uid),
                    )
                  }
                />
              }
            >
              <Select
                showSearch
                labelInValue
                filterOption={false}
                style={{ width: "100%", marginBottom: 8 }}
                placeholder="Search vendor"
                value={v.vendor}
                options={vendorOptions}
                loading={searching}
                onSearch={searchVendors}
                onChange={(opt) => onVendorSelect(v.uid, opt)}
                notFoundContent={searching ? "Searching..." : null}
              />
              <Select
                style={{ width: "100%", marginBottom: 8 }}
                placeholder="Branch"
                value={v.branch}
                options={v.branches}
                disabled={!v.vendor}
                onChange={(b) => onBranchSelect(v.uid, v.vendor?.value, b)}
              />
              {v.gsttype && (
                <div style={{ marginBottom: 8 }}>
                  <Typography.Text type="secondary">GST: </Typography.Text>
                  {v.gsttype === "L" ? "Local" : "Inter-state"}
                </div>
              )}
              <div style={{ marginBottom: 8 }}>
                {fileInput(v.file, (f) => updateVendor(v.uid, { file: f }))}
              </div>
              <Input.TextArea
                rows={2}
                placeholder="Remark (optional)"
                value={v.remark}
                onChange={(e) => updateVendor(v.uid, { remark: e.target.value })}
              />
            </Card>
          </Col>
        ))}

        {extraVendors.length < MAX_EXTRA_VENDORS && (
          <Col xs={24} lg={8}>
            <div
              role="button"
              tabIndex={0}
              onClick={addVendor}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && addVendor()}
              style={{
                height: "100%",
                minHeight: 120,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                border: "1px dashed #bfbfbf",
                borderRadius: 8,
                background: "#fafafa",
                color: "#595959",
                cursor: "pointer",
              }}
            >
              <PlusOutlined style={{ fontSize: 20 }} />
              <span>Add vendor</span>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {MAX_EXTRA_VENDORS - extraVendors.length} more allowed
              </Typography.Text>
            </div>
          </Col>
        )}
      </Row>

      <Card size="small" title="Rates" style={{ marginTop: 12 }}>
        {lines.length ? (
          <Table
            size="small"
            pagination={false}
            columns={columns}
            dataSource={lines}
            scroll={{ x: true }}
            summary={() => (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={3}>
                  <strong>Total (before tax)</strong>
                </Table.Summary.Cell>
                {allTotals.map((t, i) => (
                  <Table.Summary.Cell index={i + 3} key={i}>
                    <strong>{formatAmount(t)}</strong>
                    {t > 0 && t === lowest && allTotals.length > 1 && (
                      <Tag color="green" style={{ marginLeft: 6 }}>
                        Lowest
                      </Tag>
                    )}
                  </Table.Summary.Cell>
                ))}
              </Table.Summary.Row>
            )}
          />
        ) : (
          <Empty description="No components" />
        )}
      </Card>

      <Space style={{ marginTop: 16 }}>
        <Button onClick={onBack}>Back</Button>
        <Button type="primary" loading={loading} onClick={handleSubmit}>
          Send for approval
        </Button>
      </Space>
    </div>
  );
}
