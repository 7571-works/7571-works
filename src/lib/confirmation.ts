export type Receipt = { err: unknown; confirmationStatus?: string } | null;

// A failed lookup says nothing about whether a submitted transaction landed.
export async function waitForReceipt(
  read: () => Promise<Receipt>,
  options: { attempts?: number; delay?: () => Promise<void> } = {},
): Promise<"confirmed" | "pending"> {
  const attempts = options.attempts ?? 30;
  const delay =
    options.delay ?? (() => new Promise<void>((r) => setTimeout(r, 2000)));
  for (let i = 0; i < attempts; i++) {
    let receipt: Receipt;
    try {
      receipt = await read();
    } catch {
      if (i + 1 < attempts) await delay();
      continue;
    }
    if (receipt?.err != null)
      throw Error("Transaction failed onchain. Inspect the receipt.");
    if (["confirmed", "finalized"].includes(receipt?.confirmationStatus || ""))
      return "confirmed";
    if (i + 1 < attempts) await delay();
  }
  return "pending";
}
