import { voucherSchema } from "@/features/vouchers/domain";
import { requireAdmin } from "@/server/auth";
import { apiError, HttpError, readJson } from "@/server/http";
import { renderVoucherPdf, VoucherLayoutError } from "@/server/vouchers/pdf";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const data = voucherSchema.parse(await readJson(request, 65_536));
    const pdf = await renderVoucherPdf(data);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="Voucher_STG.pdf"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof VoucherLayoutError)
      return apiError(new HttpError(400, error.message));
    if (
      error instanceof Error &&
      error.message.includes("WinAnsi cannot encode")
    ) {
      return apiError(
        new HttpError(
          400,
          "Quitá los emojis o símbolos especiales de los datos del voucher y volvé a intentar.",
        ),
      );
    }
    return apiError(error);
  }
}
