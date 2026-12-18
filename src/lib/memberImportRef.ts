import { doc, type Firestore } from "firebase/firestore";

export const getMemberImportRef = (
  firestore: Firestore,
  monthId: string,
  importId: string,
  memberId: string,
) => doc(firestore, "months", monthId, "invoiceImports", `member:${memberId}:${importId}`);
