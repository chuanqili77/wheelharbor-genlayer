import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

export const rpc = "https://studio.genlayer.com/api";
export const chain = { ...studionet, rpcUrls: { default: { http: [rpc] } } };
export const reader = createClient({ chain });
export const explorer = "https://explorer-studio-next.genlayer.com";
export async function read(address, functionName, args = []) {
  for (let i = 0; ; i++) {
    try {
      return await reader.readContract({
        address,
        functionName,
        args,
        transactionHashVariant: "latest-final",
      });
    } catch (e) {
      const limited = /429|rate limit|-32029/i.test(String(e));
      if (i >= (limited ? 3 : 2)) throw e;
      await new Promise((r) =>
        setTimeout(r, limited ? [6000, 16000, 32000][i] : 1500),
      );
    }
  }
}
export async function finality(hash, progress = () => {}) {
  for (let i = 0; i < 180; i++) {
    const tx = await reader.getTransaction({ hash }).catch(() => null);
    if (tx) {
      const statusName =
        tx.statusName ??
        ({ 7: "FINALIZED", 8: "CANCELED" }[tx.status] || tx.status);
      progress(statusName);
      if (
        ["FINALIZED", "UNDETERMINED", "CANCELED", "CANCELLED"].includes(
          statusName,
        )
      ) {
        const receipts = [tx.consensus_data?.leader_receipt].flat();
        const leader =
          receipts.find((receipt) => receipt?.mode === "leader") ?? receipts[0];
        return {
          ...tx,
          statusName,
          txExecutionResultName:
            leader?.execution_result ?? tx.txExecutionResultName,
          reason: leader?.result?.payload,
        };
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  throw new Error(
    "Finality is still unconfirmed. Use the transaction link to track this submission.",
  );
}
export const succeeded = (tx) =>
  tx.statusName === "FINALIZED" &&
  (tx.result_name === "MAJORITY_AGREE" ||
    [6, "MAJORITY_AGREE"].includes(tx.result)) &&
  tx.txExecutionResultName === "SUCCESS";

export async function transactionFees() {
  const { distribution, feeValue } = await reader.estimateTransactionFees();
  return { distribution, feeValue };
}
