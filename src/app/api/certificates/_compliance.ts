import type { CertificateStatus, DatabaseSchema } from "@/lib/types";
import { computeCertStatus } from "@/lib/utils";

export function recomputeSupplierAndStyleStatuses(
  db: DatabaseSchema,
  orgId: string,
  supplierId: string
): void {
  const supplier = db.suppliers.find(
    (s) => s.id === supplierId && s.orgId === orgId && !s.deletedAt
  );
  const orgCerts = db.certificates.filter(
    (c) => c.orgId === orgId && !c.deletedAt
  );

  if (supplier) {
    const supCerts = orgCerts.filter((c) => c.supplierId === supplier.id);
    if (supCerts.length === 0) {
      supplier.status = "invited";
    } else {
      const statuses: CertificateStatus[] = supCerts.map((c) =>
        computeCertStatus(c.validUntil, c.status)
      );
      if (statuses.some((s) => s === "expired" || s === "rejected")) {
        supplier.status = "blocked";
      } else if (statuses.some((s) => s === "expiring" || s === "pending_review")) {
        supplier.status = "warning";
      } else {
        supplier.status = "compliant";
      }
    }
  }

  for (const style of db.styles) {
    if (style.orgId !== orgId || style.deletedAt || style.status === "minted") {
      continue;
    }
    const relevantCerts = orgCerts.filter(
      (c) => c.styleId === style.id || style.supplierIds.includes(c.supplierId)
    );
    const hasExpired = style.requiredStandards.some((std) =>
      relevantCerts.some(
        (c) =>
          c.standard === std &&
          computeCertStatus(c.validUntil, c.status) === "expired"
      )
    );
    const allMet = style.requiredStandards.every((std) =>
      relevantCerts.some((c) => {
        if (c.standard !== std) return false;
        const st = computeCertStatus(c.validUntil, c.status);
        return st === "verified" || st === "expiring";
      })
    );
    style.status = hasExpired ? "blocked" : allMet ? "ready" : "at_risk";
    style.updatedAt = new Date().toISOString();
  }
}
