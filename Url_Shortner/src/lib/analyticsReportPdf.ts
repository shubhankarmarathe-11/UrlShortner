import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export interface AnalyticsEntry {
  userip: string;
  clickedAt: string;
  userAgent: string;
  browser: string;
  os: string;
  deviceType: string;
  referer: string;
  responseTimeMs: number | null;
  _id: string;
}

export interface AnalyticsReportInput {
  analyticsId: string;
  clickedCount: number;
  uniqueVisitors: number;
  avgLatency: number | null;
  logs: AnalyticsEntry[];
}

function getTopCounts(values: string[], limit = 5): [string, number][] {
  const counts = new Map<string, number>();
  values.forEach((raw) => {
    const key = raw?.trim() || "Unknown";
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

/**
 * Generates a structured PDF analytics report and starts browser download.
 */
export function downloadAnalyticsPdfReport({
  analyticsId,
  clickedCount,
  uniqueVisitors,
  avgLatency,
  logs,
}: AnalyticsReportInput): string {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const generatedAt = new Date().toLocaleString();

  // Header Banner
  doc.setFillColor(79, 70, 229); // Indigo-600
  doc.rect(0, 0, pageWidth, 34, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("UrlShortner — Link Analytics Report", marginX, 15);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(224, 231, 255);
  doc.text(`Analytics ID: ${analyticsId || "N/A"}`, marginX, 23);
  doc.text(`Generated: ${generatedAt}`, marginX, 28.5);

  // Summary KPI Cards
  const kpiTop = 42;
  const kpiGap = 4;
  const kpiWidth = (pageWidth - marginX * 2 - kpiGap * 3) / 4;
  const kpiHeight = 22;

  const kpis = [
    { label: "TOTAL CLICKS", value: String(clickedCount) },
    { label: "UNIQUE IPS", value: String(uniqueVisitors) },
    {
      label: "AVG LATENCY",
      value: avgLatency !== null ? `${avgLatency} ms` : "-",
    },
    { label: "STREAM LOGS", value: String(logs.length) },
  ];

  kpis.forEach((kpi, index) => {
    const x = marginX + index * (kpiWidth + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, kpiTop, kpiWidth, kpiHeight, 2.5, 2.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3.5, kpiTop + 7);

    doc.setFontSize(14);
    doc.setTextColor(30, 41, 59);
    doc.text(kpi.value, x + 3.5, kpiTop + 16.5);
  });

  let nextY = kpiTop + kpiHeight + 10;

  // Breakdown Summary Table (Browsers, OS, Devices)
  if (logs.length > 0) {
    const topBrowsers = getTopCounts(logs.map((l) => l.browser), 4);
    const topOs = getTopCounts(logs.map((l) => l.os), 4);
    const topDevices = getTopCounts(logs.map((l) => l.deviceType || "Desktop"), 4);

    const maxRows = Math.max(
      topBrowsers.length,
      topOs.length,
      topDevices.length,
    );

    const breakdownRows = Array.from({ length: maxRows }, (_, idx) => {
      const b = topBrowsers[idx];
      const o = topOs[idx];
      const d = topDevices[idx];
      return [
        b ? `${b[0]} (${b[1]})` : "-",
        o ? `${o[0]} (${o[1]})` : "-",
        d ? `${d[0]} (${d[1]})` : "-",
      ];
    });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text("Audience & Environment Breakdown", marginX, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      margin: { left: marginX, right: marginX },
      head: [["Top Browsers", "Operating Systems", "Device Types"]],
      body: breakdownRows,
      theme: "grid",
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontStyle: "bold",
        fontSize: 8.5,
      },
      bodyStyles: {
        textColor: [30, 41, 59],
        fontSize: 8.5,
      },
      styles: {
        cellPadding: 2.5,
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
    });

    const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } })
      .lastAutoTable;
    nextY = (lastTable?.finalY ?? nextY + 25) + 10;
  }

  // Detailed Visitor Logs Table
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Detailed Visitor Logs (${logs.length})`, marginX, nextY);

  const logRows =
    logs.length > 0
      ? logs.map((item, index) => [
          String(index + 1),
          item.userip || "Unknown",
          item.clickedAt ? new Date(item.clickedAt).toLocaleString() : "-",
          item.browser || "Unknown",
          item.os || "Unknown",
          item.deviceType || "Desktop",
          item.referer && item.referer !== "-" ? item.referer : "Direct / None",
          item.responseTimeMs !== null && item.responseTimeMs !== undefined
            ? `${item.responseTimeMs} ms`
            : "-",
        ])
      : [["-", "No click events recorded yet", "-", "-", "-", "-", "-", "-"]];

  autoTable(doc, {
    startY: nextY + 3,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [
      [
        "#",
        "Visitor IP",
        "Timestamp",
        "Browser",
        "OS",
        "Device",
        "Referer",
        "Latency",
      ],
    ],
    body: logRows,
    theme: "striped",
    headStyles: {
      fillColor: [79, 70, 229],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    bodyStyles: {
      textColor: [30, 41, 59],
      fontSize: 7.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 8, halign: "center" },
      1: { cellWidth: 26 },
      2: { cellWidth: 32 },
      3: { cellWidth: 20 },
      4: { cellWidth: 20 },
      5: { cellWidth: 18 },
      6: { cellWidth: "auto" },
      7: { cellWidth: 16, halign: "right" },
    },
    styles: {
      cellPadding: 2.2,
      overflow: "linebreak",
    },
  });

  // Page Footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text("Generated by UrlShortner", marginX, pageHeight - 8);
    doc.text(
      `Page ${page} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: "right" },
    );
  }

  const safeId = (analyticsId || "link").replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `urlshortner-analytics-${safeId}.pdf`;
  doc.save(filename);
  return filename;
}
