export function formatInrFromPaise(paiseStr: string | number | bigint): string {
  try {
    const paise = BigInt(paiseStr);
    const negative = paise < BigInt(0);
    const abs = negative ? -paise : paise;
    const rupees = abs / BigInt(100);
    const fraction = (abs % BigInt(100)).toString().padStart(2, '0');
    const formattedRupees = new Intl.NumberFormat('en-IN').format(rupees);
    return `${negative ? '-' : ''}₹${formattedRupees}.${fraction}`;
  } catch {
    return '₹0.00';
  }
}

export function inrInputToPaise(inrStr: string): string | null {
  const cleaned = inrStr.trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return String(Math.round(num * 100));
}

export function shortId(id: string | null | undefined, length = 12): string {
  if (!id) return '—';
  return id.length > length ? `${id.slice(0, length)}…` : id;
}

export function formatTimestampIst(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}
