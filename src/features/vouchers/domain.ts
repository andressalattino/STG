import { z } from "zod";

export const roomTypes = [
  "Individual",
  "Doble matrimonial",
  "Doble twin",
  "Triple matrimonial",
  "Triple twin",
  "Cuádruple",
  "Otra",
] as const;

export const mealPlans = [
  "Desayuno",
  "Media pensión",
  "Pensión completa",
  "All inclusive",
] as const;

export const voucherLimits = {
  passengers: 60,
  rooms: 30,
  name: 120,
  detail: 240,
  comments: 3000,
} as const;

function requiredText(label: string, max: number = voucherLimits.detail) {
  return z.string().trim().min(1, `Completá ${label}.`).max(max);
}

function count(label: string, min = 0) {
  return z
    .int(`Ingresá un número entero para ${label}.`)
    .min(min)
    .max(voucherLimits.passengers);
}

const roomSchema = z
  .object({
    type: z.enum(roomTypes),
    customType: requiredText(
      "el tipo de habitación",
      voucherLimits.name,
    ).optional(),
    quantity: count("la cantidad de habitaciones", 1),
  })
  .refine((room) => room.type !== "Otra" || Boolean(room.customType), {
    path: ["customType"],
    message: "Escribí el tipo de habitación cuando elijas Otra.",
  });

export const voucherSchema = z.object({
  passengers: z
    .array(
      requiredText("el nombre y apellido de cada pasajero", voucherLimits.name),
    )
    .min(1)
    .max(voucherLimits.passengers),
  transport: z.object({
    seats: count("la cantidad de butacas", 1),
    seatType: requiredText("el tipo de butaca", voucherLimits.name).optional(),
    seatLocations: requiredText("la ubicación de las butacas"),
    departureDate: z.iso.date("Ingresá una fecha de salida válida."),
    origin: requiredText("el lugar de origen", voucherLimits.name),
    destination: requiredText("el destino", voucherLimits.name),
    oneWay: z.boolean(),
    boardingPlace: requiredText("el lugar de embarque"),
    boardingTime: z
      .string()
      .regex(
        /^([01]\d|2[0-3]):[0-5]\d$/,
        "Ingresá una hora de embarque válida.",
      ),
    vehicle: requiredText("la unidad de transporte"),
    coordinator: requiredText("el coordinador").optional(),
  }),
  hotel: z
    .object({
      name: requiredText("el nombre del hotel", voucherLimits.name),
      adults: count("la cantidad de adultos"),
      children: count("la cantidad de niños"),
      babies: count("la cantidad de bebés"),
      checkIn: z.iso.date("Ingresá una fecha de ingreso válida."),
      checkOut: z.iso.date("Ingresá una fecha de salida del hotel válida."),
      rooms: z.array(roomSchema).min(1).max(voucherLimits.rooms),
      mealPlan: z.enum(mealPlans, "Elegí el tipo de pensión."),
      comments: requiredText(
        "los comentarios",
        voucherLimits.comments,
      ).optional(),
    })
    .refine((hotel) => hotel.checkOut > hotel.checkIn, {
      path: ["checkOut"],
      message: "La salida del hotel tiene que ser posterior al ingreso.",
    }),
});

export type VoucherData = z.infer<typeof voucherSchema>;
