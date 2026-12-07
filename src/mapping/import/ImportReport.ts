import { Report, type ReportSpec } from "../instruction/Report.js";

export interface ImportReportSpec extends ReportSpec {
  readonly committed: boolean;
}

export class ImportReport extends Report {
  readonly committed: boolean;

  constructor(spec: ImportReportSpec) {
    super(spec);
    this.committed = spec.committed;
  }

  get succeeded(): boolean {
    return this.completed && this.committed;
  }

  override toJSON() {
    return {
      ...super.toJSON(),
      committed: this.committed,
      succeeded: this.succeeded,
    };
  }
}
