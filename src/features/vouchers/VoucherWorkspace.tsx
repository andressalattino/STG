import { Download, ExternalLink, Plus, Trash2 } from "lucide-react";
import {
  type ComponentProps,
  type FormEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Field } from "@/components/site/shared";
import { FinanceHeader } from "@/features/finance/FinanceHeader";
import { authenticatedFetch } from "@/lib/api";
import { mealPlans, roomTypes, voucherLimits, voucherSchema } from "./domain";

const columns = "grid gap-4 sm:grid-cols-2";
const card = "space-y-5 rounded-lg border border-line bg-surface p-4 sm:p-6";
const passengerSlots = Array.from(
  { length: voucherLimits.passengers },
  (_, index) => index + 1,
);

function Input({
  label,
  ...props
}: ComponentProps<"input"> & { label: string }) {
  return (
    <Field label={label}>
      <input className="admin-input min-w-0" required {...props} />
    </Field>
  );
}

function SelectField({
  label,
  placeholder,
  options,
  ...props
}: ComponentProps<"select"> & {
  label: string;
  placeholder: string;
  options: readonly string[];
}) {
  const id = useId();
  return (
    <div className="receipt-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        defaultValue=""
        className="admin-input min-w-0"
        required
        {...props}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </div>
  );
}

function Checkbox({
  label,
  ...props
}: ComponentProps<"input"> & { label: string }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
      <input
        className="size-4 shrink-0 accent-stg-blue"
        type="checkbox"
        {...props}
      />
      {label}
    </label>
  );
}

function RoomFields({
  id,
  number,
  onRemove,
}: {
  id: number;
  number: number;
  onRemove?: () => void;
}) {
  const [custom, setCustom] = useState(false);
  return (
    <fieldset className="space-y-3 rounded-md border border-line bg-subtle p-3 sm:p-4">
      <legend className="px-2 text-sm font-black">Habitación {number}</legend>
      <div className={columns}>
        <SelectField
          label="Tipo de habitación"
          name={`room-type-${id}`}
          placeholder="Elegí un tipo"
          options={roomTypes}
          onChange={(event) => setCustom(event.target.value === "Otra")}
        />
        <Input
          label="Cantidad de habitaciones"
          name={`room-quantity-${id}`}
          type="number"
          min={1}
          max={voucherLimits.passengers}
          defaultValue={1}
        />
      </div>
      <div hidden={!custom}>
        <Input
          label="Especificá el tipo de habitación"
          name={`room-custom-${id}`}
          maxLength={voucherLimits.name}
          disabled={!custom}
        />
      </div>
      {onRemove && (
        <button
          className="btn-secondary text-danger"
          type="button"
          onClick={onRemove}
          aria-label={`Quitar habitación ${number}`}
        >
          <Trash2 size={16} aria-hidden="true" /> Quitar
        </button>
      )}
    </fieldset>
  );
}

export function VoucherWorkspace({ onLogout }: { onLogout: () => void }) {
  const [passengerCount, setPassengerCount] = useState(1);
  const [passengerNames, setPassengerNames] = useState<string[]>([]);
  const [includeSeatType, setIncludeSeatType] = useState(false);
  const [includeCoordinator, setIncludeCoordinator] = useState(false);
  const [includeComments, setIncludeComments] = useState(false);
  const [rooms, setRooms] = useState([0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const nextRoomId = useRef(1);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (pdfUrl) return () => URL.revokeObjectURL(pdfUrl);
  }, [pdfUrl]);

  function invalidatePdf() {
    setError("");
    setPdfUrl("");
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    invalidatePdf();
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? "");
    const number = (name: string) => Number(text(name));
    const optional = (name: string) =>
      values.has(name) ? text(name) : undefined;
    const parsed = voucherSchema.safeParse({
      passengers: values.getAll("passenger"),
      transport: {
        seats: number("seats"),
        seatType: optional("seatType"),
        seatLocations: text("seatLocations"),
        departureDate: text("departureDate"),
        origin: text("origin"),
        destination: text("destination"),
        oneWay: values.has("oneWay"),
        boardingPlace: text("boardingPlace"),
        boardingTime: text("boardingTime"),
        vehicle: text("vehicle"),
        coordinator: optional("coordinator"),
      },
      hotel: {
        name: text("hotel"),
        adults: number("adults"),
        children: number("children"),
        babies: number("babies"),
        checkIn: text("checkIn"),
        checkOut: text("checkOut"),
        rooms: rooms.map((id) => ({
          type: text(`room-type-${id}`),
          customType: optional(`room-custom-${id}`),
          quantity: number(`room-quantity-${id}`),
        })),
        mealPlan: text("mealPlan"),
        comments: optional("comments"),
      },
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const response = await authenticatedFetch("/api/vouchers/pdf", {
        method: "POST",
        body: JSON.stringify(parsed.data),
        signal: controller.signal,
      });
      const pdf = await response.blob();
      if (!controller.signal.aborted) setPdfUrl(URL.createObjectURL(pdf));
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(
          cause instanceof Error
            ? cause.message
            : "No se pudo generar el voucher.",
        );
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <FinanceHeader
        title="Voucher"
        description="Completá el transporte y el alojamiento para generar un PDF A4. La carilla de documentación y equipaje se incluye automáticamente."
        onLogout={onLogout}
      />
      <form className="space-y-5" onSubmit={generate} onChange={invalidatePdf}>
        <fieldset disabled={busy} className={card}>
          <legend className="px-2 text-xl font-black">Transporte</legend>
          <Input
            label="Cantidad de pasajeros"
            type="number"
            min={1}
            max={voucherLimits.passengers}
            defaultValue={1}
            onChange={(event) => {
              if (event.target.validity.valid)
                setPassengerCount(event.target.valueAsNumber);
            }}
          />
          <div className={columns}>
            {passengerSlots.slice(0, passengerCount).map((slot) => (
              <Input
                key={slot}
                name="passenger"
                label={`Nombre y apellido del pasajero ${slot}`}
                value={passengerNames[slot - 1] ?? ""}
                maxLength={voucherLimits.name}
                onChange={(event) => {
                  const value = event.target.value;
                  setPassengerNames((current) => {
                    const names = [...current];
                    names[slot - 1] = value;
                    return names;
                  });
                }}
              />
            ))}
          </div>
          <div className={columns}>
            <Input
              name="seats"
              label="Cantidad de butacas"
              type="number"
              min={1}
              max={voucherLimits.passengers}
              defaultValue={1}
            />
            <Input
              name="seatLocations"
              label="Ubicación de las butacas"
              maxLength={voucherLimits.detail}
              placeholder="Ej. 3 y 4"
            />
          </div>
          <Checkbox
            label="Agregar tipo de butaca"
            checked={includeSeatType}
            onChange={(event) => setIncludeSeatType(event.target.checked)}
          />
          <div hidden={!includeSeatType}>
            <Input
              name="seatType"
              label="Tipo de butaca"
              maxLength={voucherLimits.name}
              disabled={!includeSeatType}
            />
          </div>
          <div className={columns}>
            <Input
              name="origin"
              label="Lugar de origen"
              maxLength={voucherLimits.name}
            />
            <Input
              name="destination"
              label="Destino"
              maxLength={voucherLimits.name}
            />
            <Input name="departureDate" label="Fecha de salida" type="date" />
            <Checkbox name="oneWay" label="Solo ida" />
            <Input
              name="boardingPlace"
              label="Lugar de embarque"
              maxLength={voucherLimits.detail}
            />
            <Input name="boardingTime" label="Hora de embarque" type="time" />
          </div>
          <Input
            name="vehicle"
            label="Unidad de transporte"
            maxLength={voucherLimits.detail}
            placeholder="Ej. Empresa, interno y patente"
          />
          <Checkbox
            label="Agregar coordinador"
            checked={includeCoordinator}
            onChange={(event) => setIncludeCoordinator(event.target.checked)}
          />
          <div hidden={!includeCoordinator}>
            <Input
              name="coordinator"
              label="Coordinador"
              maxLength={voucherLimits.detail}
              disabled={!includeCoordinator}
            />
          </div>
        </fieldset>

        <fieldset disabled={busy} className={card}>
          <legend className="px-2 text-xl font-black">Alojamiento</legend>
          <Input
            name="hotel"
            label="Nombre del hotel"
            maxLength={voucherLimits.name}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              name="adults"
              label="Adultos"
              type="number"
              min={0}
              max={voucherLimits.passengers}
              defaultValue={1}
            />
            <Input
              name="children"
              label="Niños"
              type="number"
              min={0}
              max={voucherLimits.passengers}
              defaultValue={0}
            />
            <Input
              name="babies"
              label="Bebés"
              type="number"
              min={0}
              max={voucherLimits.passengers}
              defaultValue={0}
            />
          </div>
          <div className={columns}>
            <Input
              name="checkIn"
              label="Fecha de ingreso al hotel"
              type="date"
            />
            <Input
              name="checkOut"
              label="Fecha de salida del hotel"
              type="date"
            />
          </div>
          {rooms.map((id, index) => (
            <RoomFields
              key={id}
              id={id}
              number={index + 1}
              onRemove={
                rooms.length > 1
                  ? () => {
                      setRooms((current) =>
                        current.filter((roomId) => roomId !== id),
                      );
                      invalidatePdf();
                    }
                  : undefined
              }
            />
          ))}
          <button
            type="button"
            className="btn-secondary"
            disabled={rooms.length >= voucherLimits.rooms}
            onClick={() => {
              const id = nextRoomId.current++;
              setRooms((current) => [...current, id]);
              invalidatePdf();
            }}
          >
            <Plus size={16} aria-hidden="true" /> Agregar habitación
          </button>
          <SelectField
            label="Tipo de pensión"
            name="mealPlan"
            placeholder="Elegí una pensión"
            options={mealPlans}
          />
          <Checkbox
            label="Agregar comentarios"
            checked={includeComments}
            onChange={(event) => setIncludeComments(event.target.checked)}
          />
          <div hidden={!includeComments}>
            <Field label="Comentarios">
              <textarea
                name="comments"
                className="admin-input"
                rows={4}
                maxLength={voucherLimits.comments}
                required
                disabled={!includeComments}
              />
            </Field>
          </div>
        </fieldset>

        {error && (
          <p
            role="alert"
            className="rounded-md bg-danger-soft p-3 text-sm font-semibold text-danger"
          >
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Generando PDF…" : "Generar voucher"}
        </button>
      </form>

      {pdfUrl && (
        <section className={`mt-6 ${card}`} aria-label="Voucher generado">
          <h2 className="text-xl font-black" role="status">
            Voucher listo para imprimir
          </h2>
          <div className="flex flex-wrap gap-3">
            <a href={pdfUrl} download="Voucher_STG.pdf" className="btn-primary">
              <Download size={16} aria-hidden="true" /> Descargar PDF
            </a>
            <a
              href={pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary"
            >
              <ExternalLink size={16} aria-hidden="true" /> Abrir PDF
            </a>
          </div>
          <p className="text-sm text-muted">
            Imprimí en A4 al 100 % y cortá por las líneas punteadas.
          </p>
          <iframe
            title="Vista previa del voucher"
            src={pdfUrl}
            className="h-[65vh] w-full rounded-md border border-line"
          />
        </section>
      )}
    </div>
  );
}
