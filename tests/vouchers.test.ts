import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decodePDFRawStream,
  PDFArray,
  PDFDocument,
  type PDFPage,
  PDFRawStream,
} from "pdf-lib";
import {
  type VoucherData,
  voucherSchema,
} from "../src/features/vouchers/domain";
import {
  renderVoucherPdf,
  VoucherLayoutError,
} from "../src/server/vouchers/pdf";

const example: VoucherData = {
  passengers: ["Lucía Pérez", "Martín Fernández"],
  transport: {
    seats: 2,
    seatType: "Semi cama",
    seatLocations: "3 y 4",
    departureDate: "2027-01-15",
    origin: "Mendoza",
    destination: "Villa de Merlo",
    oneWay: true,
    boardingPlace: "Terminal de Ómnibus, plataforma 24",
    boardingTime: "23:45",
    vehicle: "Transporte de ejemplo, interno 1016",
    coordinator: "Laura Méndez",
  },
  hotel: {
    name: "Hotel de ejemplo",
    adults: 2,
    children: 0,
    babies: 0,
    checkIn: "2027-01-16",
    checkOut: "2027-01-20",
    rooms: [
      { type: "Doble twin", quantity: 1 },
      { type: "Otra", customType: "Suite accesible", quantity: 1 },
    ],
    mealPlan: "Pensión completa",
    comments: "Ingreso por la recepción principal.",
  },
};

function readPage(page: PDFPage) {
  const contents = page.node.Contents();
  assert.ok(contents instanceof PDFArray);
  const operations = contents
    .asArray()
    .map((ref) => {
      const stream = page.doc.context.lookup(ref);
      assert.ok(stream instanceof PDFRawStream);
      return Buffer.from(decodePDFRawStream(stream).decode()).toString();
    })
    .join("\n");
  const text = Array.from(operations.matchAll(/<([\da-f]+)> Tj/gi), ([, hex]) =>
    Buffer.from(hex, "hex").toString("latin1"),
  ).join("\n");
  return {
    text,
    cutLines: operations.match(/\[1\.2 3\.2\] 0 d/g)?.length ?? 0,
  };
}

test("voucher validates optional fields, custom room types and hotel dates", () => {
  const data = voucherSchema.parse(example);
  assert.equal(data.hotel.rooms[1].customType, "Suite accesible");
  const { seatType, coordinator, ...transport } = data.transport;
  const { comments, ...hotel } = data.hotel;
  assert.ok(voucherSchema.safeParse({ ...data, transport, hotel }).success);
  assert.ok(
    !voucherSchema.safeParse({
      ...data,
      transport: { ...transport, boardingTime: "24:00" },
    }).success,
  );
  assert.ok(
    !voucherSchema.safeParse({
      ...data,
      hotel: { ...hotel, checkOut: hotel.checkIn },
    }).success,
  );
  assert.ok(
    !voucherSchema.safeParse({
      ...data,
      hotel: { ...hotel, rooms: [{ type: "Otra", quantity: 1 }] },
    }).success,
  );
});

test("voucher fits three complete panels and two cut lines on an A4 sheet", async () => {
  const pdf = await PDFDocument.load(await renderVoucherPdf(example));
  assert.equal(pdf.getPageCount(), 1);
  const [page] = pdf.getPages();
  assert.deepEqual(page.getSize(), { width: 595.28, height: 841.89 });
  const { text, cutLines } = readPage(page);
  assert.equal(cutLines, 2);
  assert.match(text, /DOCUMENTACIÓN[\s\S]*TRANSPORTE[\s\S]*ALOJAMIENTO/);
  for (const value of [
    "Semi cama",
    "Solo ida",
    "23:45 h",
    "Laura Méndez",
    "Lucía Pérez",
    "Suite accesible",
    "Pensión completa",
    "Ingreso por la recepción principal.",
  ]) {
    assert.ok(text.includes(value), value);
  }
});

test("a long hotel panel moves to the second sheet with its header and all content", async () => {
  const comments = Array.from(
    { length: 24 },
    (_, i) => `Detalle de alojamiento ${i + 1}`,
  ).join("\n");
  const data = {
    ...example,
    transport: {
      ...example.transport,
      oneWay: false,
      seatType: undefined,
      coordinator: undefined,
    },
    hotel: { ...example.hotel, comments },
  };
  const pdf = await PDFDocument.load(await renderVoucherPdf(data));
  assert.equal(pdf.getPageCount(), 2);
  const [first, second] = pdf.getPages().map(readPage);
  assert.match(first.text, /DOCUMENTACIÓN[\s\S]*TRANSPORTE/);
  assert.match(first.text, /Ida\s+y\s+regreso/);
  assert.doesNotMatch(
    first.text,
    /ALOJAMIENTO|Detalle de alojamiento|Semi cama|Coordinador/,
  );
  assert.equal(first.cutLines, 1);
  assert.match(
    second.text,
    /ALOJAMIENTO[\s\S]*Detalle de alojamiento 1[\s\S]*Detalle de alojamiento 24/,
  );
  assert.equal(second.cutLines, 0);
  await assert.rejects(
    renderVoucherPdf({
      ...data,
      hotel: { ...data.hotel, comments: "Detalle\n".repeat(100) },
    }),
    VoucherLayoutError,
  );
});
