/* eslint-disable @typescript-eslint/no-require-imports */
/* eslint-disable @typescript-eslint/no-var-requires */
// scripts/verify-rbac-report.js

const fs = require('fs');
const path = require('path');

const REPORT_PATH = path.join(process.cwd(), 'rbac_audit', 'report.json');

function verifyRbacReport() {
  try {
    if (!fs.existsSync(REPORT_PATH)) {
      console.log('RBAC report file not found, skipping verification. Run audit first.');
      process.exit(0);
    }

    const reportRaw = fs.readFileSync(REPORT_PATH, 'utf-8');
    const report = JSON.parse(reportRaw);

    if (!report.mismatches) {
      console.error('Error: Invalid report format. "mismatches" key not found.');
      process.exit(1);
    }

    if (report.mismatches.length > 0) {
      console.error('❌ RBAC Audit Failed: Mismatches detected.');
      report.mismatches.forEach((m: { type: string; endpoint: string; }) => {
        console.error(`- [${m.type}] ${m.endpoint}`);
      });
      process.exit(1);
    } else {
      console.log('✅ RBAC Audit Passed: No mismatches found.');
      process.exit(0);
    }
  } catch (error) {
    console.error('Error verifying RBAC report:', (error as Error).message);
    process.exit(1);
  }
}

verifyRbacReport();