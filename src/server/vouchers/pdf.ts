import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  PDFDocument,
  type PDFFont,
  type PDFPage,
  rgb,
  StandardFonts,
} from "pdf-lib";
import { companyAddress } from "@/data/site";
import { travelDateDisplay } from "@/features/receipts/domain";
import type { VoucherData } from "@/features/vouchers/domain";

const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 21;
const width = pageWidth - margin * 2;
const padding = 11;
const headerHeight = 60;
const cutGap = 15;
const ink = rgb(0.05, 0.09, 0.15);
const blue = rgb(0.07, 0.23, 0.41);
const paleBlue = rgb(0.88, 0.95, 0.99);
const divider = rgb(0.77, 0.83, 0.88);

type Cell = { label?: string; text: string };
type Row = { cells: Cell[]; highlight?: boolean; bold?: boolean };
type Card = {
  title: string[];
  rows: Row[];
  minimumHeight: number;
  labelsOnOwnLine?: boolean;
};

export class VoucherLayoutError extends Error {}

function row(...cells: Cell[]): Row {
  return { cells };
}

function voucherCards(data: VoucherData): Card[] {
  const { passengers, transport, hotel } = data;
  const passengerList = passengers
    .map((name, index) => `${index + 1}) ${name}`)
    .join("   ·   ");
  const operator = { label: "Operador responsable", text: "Grupo STG SRL" };
  const rooms = hotel.rooms
    .map((room) => {
      const type = room.type === "Otra" ? room.customType : room.type;
      return `${room.quantity} × ${type}`;
    })
    .join("   ·   ");

  return [
    {
      title: ["DOCUMENTACIÓN", "Y EQUIPAJE"],
      minimumHeight: 235,
      labelsOnOwnLine: true,
      rows: [
        row({
          label: "Documentación",
          text: "Es de exclusiva responsabilidad del pasajero presentar DNI, permisos, declaraciones juradas, aplicaciones o cualquier otra documentación necesaria para viajes nacionales e internacionales.\nEl operador no será responsable por los inconvenientes que sufrieran los pasajeros que carezcan de dicha documentación. Los documentos deberán estar vigentes y en perfecto estado de conservación.\nEn caso de que el pasajero no pudiera viajar por lo anteriormente mencionado, se aplicarán las cláusulas de desistimiento.",
        }),
        row({
          label: "Equipaje para viajes en bus",
          text: "El equipaje permitido por persona es una (1) valija mediana (55 cm) de hasta 15 kg más un bolso de mano. Si el equipaje excede esta política, el pasajero tendrá que despacharlo a su cargo por otros medios. No está permitido llevar reposeras, sombrillas, conservadoras o elementos similares.",
        }),
        row({
          label: "Equipaje para viajes en avión",
          text: "El equipaje permitido por persona es una (1) valija mediana (55 cm) de hasta 20 kg más una mochila de hasta 6 kg. Si el equipaje excede esta política, el pasajero tendrá que despacharlo a su cargo por otros medios.",
        }),
        {
          ...row({
            text: "STG Viajes no asume ninguna responsabilidad por roturas o daños de equipajes rígidos y/o frágiles.",
          }),
          bold: true,
        },
      ],
    },
    {
      title: ["VOUCHER", "TRANSPORTE"],
      minimumHeight: 225,
      rows: [
        row(
          { label: "Unidad de transporte", text: transport.vehicle },
          operator,
        ),
        row({ label: "Pasajeros", text: passengerList }),
        {
          ...row({ text: `Cantidad de pasajeros: ${passengers.length}` }),
          highlight: true,
        },
        row(
          {
            label: "Butacas",
            text: `${transport.seats}${transport.seatType ? ` · ${transport.seatType}` : ""}`,
          },
          { label: "Ubicación de las butacas", text: transport.seatLocations },
        ),
        row(
          {
            label: "Origen y destino",
            text: `${transport.origin} / ${transport.destination} (${transport.oneWay ? "Solo ida" : "Ida y regreso"})`,
          },
          {
            label: "Fecha de salida",
            text: travelDateDisplay(transport.departureDate),
          },
        ),
        row(
          { label: "Lugar de embarque", text: transport.boardingPlace },
          { label: "Hora de embarque", text: `${transport.boardingTime} h` },
        ),
        ...(transport.coordinator
          ? [row({ label: "Coordinador", text: transport.coordinator })]
          : []),
      ],
    },
    {
      title: ["VOUCHER", "ALOJAMIENTO"],
      minimumHeight: 212,
      rows: [
        row({ label: "Hotel", text: hotel.name }, operator),
        row({ label: "Pasajeros", text: passengerList }),
        row(
          { label: "Adultos", text: String(hotel.adults) },
          { label: "Niños", text: String(hotel.children) },
          { label: "Bebés", text: String(hotel.babies) },
        ),
        row(
          { label: "Ingreso al hotel", text: travelDateDisplay(hotel.checkIn) },
          {
            label: "Salida del hotel",
            text: travelDateDisplay(hotel.checkOut),
          },
        ),
        row(
          { label: "Habitaciones", text: rooms },
          { label: "Pensión", text: hotel.mealPlan },
        ),
        ...(hotel.comments
          ? [row({ label: "Comentarios", text: hotel.comments })]
          : []),
      ],
    },
  ];
}

function wrap(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
  firstWidth = maxWidth,
) {
  const lines: string[] = [];
  const lineWidth = () => (lines.length ? maxWidth : firstWidth);
  for (const paragraph of text.normalize("NFC").split(/\r\n|\n|\r/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= lineWidth()) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (font.widthOfTextAtSize(line + character, size) > lineWidth()) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

export async function renderVoucherPdf(data: VoucherData) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Voucher - STG Turismo");
  pdf.setAuthor("STG Viajes y Turismo");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const cards = voucherCards(data);

  function plan(fontSize: number) {
    const leading = fontSize + 2.6;
    const labelHeight = fontSize + 1.6;
    const planned = cards.map((card) => {
      const rows = card.rows.map((item) => {
        const font = item.bold || item.highlight ? bold : regular;
        const cellWidth = (width - padding * 2) / item.cells.length;
        const cells = item.cells.map((cell) => {
          const label =
            cell.label &&
            (card.labelsOnOwnLine ? cell.label : `${cell.label}:`);
          const indent =
            label && !card.labelsOnOwnLine
              ? bold.widthOfTextAtSize(label, fontSize - 0.5) + 4
              : 0;
          const labelSpace = label && card.labelsOnOwnLine ? labelHeight : 0;
          return {
            label,
            indent,
            labelSpace,
            lines: wrap(
              cell.text,
              font,
              fontSize,
              cellWidth - 12,
              cellWidth - 12 - indent,
            ),
          };
        });
        const height =
          Math.max(
            ...cells.map(
              (cell) => cell.lines.length * leading + cell.labelSpace,
            ),
          ) + 5;
        return { ...item, font, cells, cellWidth, height };
      });
      return {
        ...card,
        rows,
        height: Math.max(
          card.minimumHeight,
          headerHeight +
            padding * 2 +
            rows.reduce((total, item) => total + item.height, 0),
        ),
      };
    });

    let top = margin;
    let pageIndex = 0;
    const placements = planned.map((card) => {
      if (card.height > pageHeight - margin * 2) return null;
      if (top + card.height > pageHeight - margin) {
        pageIndex++;
        top = margin;
      }
      const placement = { card, top, pageIndex };
      top += card.height + cutGap;
      return placement;
    });
    if (placements.some((placement) => !placement) || pageIndex > 1)
      return null;
    return {
      placements: placements.filter((placement) => placement !== null),
      fontSize,
      leading,
    };
  }

  const fitted = plan(10.5) ?? plan(9.5);
  if (!fitted) {
    throw new VoucherLayoutError(
      "El texto es demasiado extenso para mantener las tres carillas completas en dos hojas A4. Acortá los comentarios o los detalles y volvé a generar el voucher.",
    );
  }
  const layout = fitted;

  const logo = await pdf.embedPng(
    await readFile(path.join(process.cwd(), "public/logo-stg.png")),
  );
  const logoSize = logo.scaleToFit(119, 45);
  let page: PDFPage | undefined;
  let activePage = -1;
  for (const { card, top, pageIndex } of layout.placements) {
    if (!page || pageIndex !== activePage) {
      page = pdf.addPage([pageWidth, pageHeight]);
      activePage = pageIndex;
    } else {
      page.drawLine({
        start: { x: margin, y: pageHeight - top + cutGap / 2 },
        end: { x: pageWidth - margin, y: pageHeight - top + cutGap / 2 },
        color: blue,
        thickness: 0.75,
        dashArray: [1.2, 3.2],
      });
    }
    drawCard(page, card, top);
  }

  function drawCard(
    page: PDFPage,
    card: (typeof layout.placements)[number]["card"],
    top: number,
  ) {
    const { fontSize, leading } = layout;
    const left = margin + padding;
    const right = pageWidth - left;
    const titleLeft = right - 134;
    const agencyLeft = left + 131;
    function write(
      text: string,
      x: number,
      y: number,
      size: number,
      font = regular,
    ) {
      if (text)
        page.drawText(text, {
          x,
          y: pageHeight - y - size,
          size,
          font,
          color: ink,
        });
    }
    function line(
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      color = divider,
    ) {
      page.drawLine({
        start: { x: x1, y: pageHeight - y1 },
        end: { x: x2, y: pageHeight - y2 },
        thickness: 0.65,
        color,
      });
    }

    const radius = 8;
    const bottom = card.height;
    page.drawSvgPath(
      `M ${radius} 0 H ${width - radius} Q ${width} 0 ${width} ${radius} V ${bottom - radius} Q ${width} ${bottom} ${width - radius} ${bottom} H ${radius} Q 0 ${bottom} 0 ${bottom - radius} V ${radius} Q 0 0 ${radius} 0 Z`,
      { x: margin, y: pageHeight - top, borderColor: blue, borderWidth: 1.05 },
    );
    page.drawImage(logo, {
      x: left + (119 - logoSize.width) / 2,
      y: pageHeight - top - (headerHeight + logoSize.height) / 2,
      ...logoSize,
    });
    line(agencyLeft - 9, top + 9, agencyLeft - 9, top + headerHeight - 9, blue);
    line(titleLeft - 8, top + 9, titleLeft - 8, top + headerHeight - 9, blue);
    line(left, top + headerHeight, right, top + headerHeight, blue);
    const agencyLines = [
      "Leg. 11270",
      ...wrap(companyAddress, regular, 8.5, titleLeft - agencyLeft - 18),
      "Tel. (261) 5458242",
      "stg-turismo.vercel.app",
    ];
    agencyLines.forEach((text, index) => {
      write(
        text,
        agencyLeft,
        top + (headerHeight - agencyLines.length * 10) / 2 + index * 10,
        8.5,
        index === 0 ? bold : regular,
      );
    });
    card.title.forEach((title, index) => {
      const size = index === 0 ? 13.5 : 11;
      write(
        title,
        titleLeft + (134 - bold.widthOfTextAtSize(title, size)) / 2,
        top + 16 + index * 16,
        size,
        bold,
      );
    });

    let rowTop = top + headerHeight + padding;
    for (const item of card.rows) {
      if (item.highlight) {
        page.drawRectangle({
          x: left - 2,
          y: pageHeight - rowTop - item.height + 3,
          width: 156,
          height: item.height,
          color: paleBlue,
        });
      }
      item.cells.forEach((cell, index) => {
        const x = left + index * item.cellWidth;
        if (cell.label) write(cell.label, x, rowTop, fontSize - 0.5, bold);
        const textTop = rowTop + cell.labelSpace;
        cell.lines.forEach((text, lineIndex) => {
          write(
            text,
            x + (lineIndex === 0 ? cell.indent : 0),
            textTop + lineIndex * leading,
            fontSize,
            item.font,
          );
        });
      });
      rowTop += item.height;
    }
  }

  return pdf.save();
}
