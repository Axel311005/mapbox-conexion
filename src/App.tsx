import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import "./App.css";
import { RouteMap } from "./RouteMap";

type RutaPedido = {
  idRutaPedido: number;
  idPedido: number;
  secuencia: number;
  lat: number;
  lng: number;
  direccionResumen: string;
  distanciaKm?: number | null;
  duracionMin?: number | null;
};

type RutaPedidoResponse = {
  idRutaPedido: number;
  idPedido: number;
  secuencia: number;
  lat: number | string;
  lng: number | string;
  direccionResumen: string;
  distanciaKm?: number | null;
  duracionMin?: number | null;
};

type Empleado = {
  idEmpleado: number;
  nombreCompleto?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  primerNombre?: string | null;
  primerApellido?: string | null;
  [key: string]: unknown;
};

type RutaResponse = {
  idRuta: number;
  nombre: string;
  estado: string;
  distanciaKm?: number | null;
  duracionMin?: number | null;
  geometry: string | null;
  profile?: string | null;
  origenLat: number | string;
  origenLng: number | string;
  rutaPedidos?: RutaPedidoResponse[];
  empleado?: Empleado | null;
  fechaProgramada?: string | null;
};

type Ruta = {
  idRuta: number;
  nombre: string;
  estado: string;
  distanciaKm?: number | null;
  duracionMin?: number | null;
  geometry: string | null;
  profile?: string | null;
  origenLat: number;
  origenLng: number;
  rutaPedidos: RutaPedido[];
  empleado?: Empleado | null;
  fechaProgramada?: string | null;
};

const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  "http://localhost:3000/api"
).replace(/\/$/, "");
const ROUTES_ENDPOINT = `${API_BASE_URL}/rutas`;

const toNullableNumber = (value: unknown): number | null => {
  if (value == null) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export default function App() {
  const [routes, setRoutes] = useState<Ruta[]>([]);
  const [routesLoading, setRoutesLoading] = useState(false);
  const [routesError, setRoutesError] = useState<string | null>(null);

  const [selectedRouteId, setSelectedRouteId] = useState<number | null>(null);
  const [currentRoute, setCurrentRoute] = useState<Ruta | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const extractErrorMessage = useCallback(
    (error: unknown, fallback: string) => {
      if (axios.isAxiosError(error)) {
        const data = error.response?.data as { message?: string } | undefined;
        return data?.message ?? error.message ?? fallback;
      }
      if (error instanceof Error) {
        return error.message;
      }
      return fallback;
    },
    []
  );

  const normalizeRuta = useCallback((raw: RutaResponse): Ruta => {
    const rutaPedidos = (raw.rutaPedidos ?? [])
      .map((pedido) => ({
        ...pedido,
        secuencia: Number(pedido.secuencia),
        lat: toNullableNumber(pedido.lat),
        lng: toNullableNumber(pedido.lng),
      }))
      .filter(
        (pedido) =>
          typeof pedido.lat === "number" &&
          Number.isFinite(pedido.lat) &&
          typeof pedido.lng === "number" &&
          Number.isFinite(pedido.lng)
      )
      .map((pedido) => ({
        ...pedido,
        lat: pedido.lat as number,
        lng: pedido.lng as number,
      }))
      .sort((a, b) => a.secuencia - b.secuencia);

    const origenLatParsed = toNullableNumber(raw.origenLat);
    const origenLngParsed = toNullableNumber(raw.origenLng);
    if (origenLatParsed == null || origenLngParsed == null) {
      console.warn(
        "Ruta recibida sin coordenadas de origen válidas",
        raw.idRuta,
        raw.origenLat,
        raw.origenLng
      );
    }

    return {
      idRuta: raw.idRuta,
      nombre: raw.nombre,
      estado: raw.estado,
      distanciaKm: toNullableNumber(raw.distanciaKm),
      duracionMin: toNullableNumber(raw.duracionMin),
      geometry: raw.geometry ?? null,
      profile: raw.profile ?? null,
      origenLat: origenLatParsed ?? 0,
      origenLng: origenLngParsed ?? 0,
      rutaPedidos,
      empleado: raw.empleado ?? null,
      fechaProgramada: raw.fechaProgramada ?? null,
    };
  }, []);

  const loadRoutes = useCallback(
    async (options?: { signal?: AbortSignal }) => {
      const { signal } = options ?? {};
      setRoutesLoading(true);
      setRoutesError(null);
      try {
        const { data } = await axios.get<RutaResponse[]>(ROUTES_ENDPOINT, {
          signal,
        });
        const normalized = data.map(normalizeRuta);
        setRoutes(normalized);
        setSelectedRouteId((prev) => {
          if (prev && normalized.some((ruta) => ruta.idRuta === prev)) {
            return prev;
          }
          return normalized[0]?.idRuta ?? null;
        });
      } catch (error) {
        if (signal?.aborted) return;
        setRoutesError(
          extractErrorMessage(error, "No se pudieron cargar las rutas")
        );
      } finally {
        if (signal?.aborted) return;
        setRoutesLoading(false);
      }
    },
    [extractErrorMessage, normalizeRuta]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadRoutes({ signal: controller.signal });
    return () => controller.abort();
  }, [loadRoutes]);

  useEffect(() => {
    if (selectedRouteId === null) {
      setCurrentRoute(null);
      return;
    }

    const controller = new AbortController();
    const fetchRouteDetail = async () => {
      setDetailLoading(true);
      setDetailError(null);
      try {
        const { data } = await axios.get<RutaResponse>(
          `${ROUTES_ENDPOINT}/${selectedRouteId}`,
          { signal: controller.signal }
        );
        setCurrentRoute(normalizeRuta(data));
      } catch (error) {
        if (controller.signal.aborted) return;
        setCurrentRoute(null);
        setDetailError(
          extractErrorMessage(
            error,
            "No se pudo cargar el detalle de la ruta seleccionada"
          )
        );
      } finally {
        if (controller.signal.aborted) return;
        setDetailLoading(false);
      }
    };

    fetchRouteDetail();
    return () => controller.abort();
  }, [extractErrorMessage, normalizeRuta, selectedRouteId]);

  const selectedRouteSummary = useMemo(
    () => routes.find((ruta) => ruta.idRuta === selectedRouteId) ?? null,
    [routes, selectedRouteId]
  );

  const empleadoLabel = useMemo(() => {
    const source = currentRoute?.empleado ?? selectedRouteSummary?.empleado;
    if (!source) return null;
    const possibleNames = [
      source.nombreCompleto,
      source.nombres,
      [source.primerNombre, source.primerApellido].filter(Boolean).join(" "),
    ].filter((value) => (value?.trim().length ?? 0) > 0);
    return possibleNames[0]?.trim() ?? `ID ${source.idEmpleado}`;
  }, [currentRoute?.empleado, selectedRouteSummary?.empleado]);

  const handleRefresh = () => {
    loadRoutes();
  };

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <header className="sidebar__header">
          <h1>Rutas optimizadas</h1>
          <p className="sidebar__subtitle">
            Selecciona una ruta generada por el backend para verla en el mapa de
            Mapbox.
          </p>
        </header>

        <div className="sidebar__controls">
          <label className="sidebar__label" htmlFor="route-select">
            Ruta
          </label>
          <select
            id="route-select"
            className="sidebar__select"
            value={selectedRouteId ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              setSelectedRouteId(value ? Number(value) : null);
            }}
            disabled={routesLoading || routes.length === 0}
          >
            {routes.length === 0 && (
              <option value="">Sin rutas disponibles</option>
            )}
            {routes.map((ruta) => (
              <option key={ruta.idRuta} value={ruta.idRuta}>
                {ruta.nombre || `Ruta #${ruta.idRuta}`}
              </option>
            ))}
          </select>
          <button
            className="sidebar__button"
            onClick={handleRefresh}
            disabled={routesLoading}
          >
            {routesLoading ? "Actualizando..." : "Actualizar listado"}
          </button>
          {routesError && <p className="sidebar__error">{routesError}</p>}
        </div>

        {(currentRoute || selectedRouteSummary) && (
          <section className="sidebar__details">
            <h2>Resumen</h2>
            {selectedRouteSummary && (
              <ul className="detail-list">
                <li>
                  <strong>Estado:</strong> {selectedRouteSummary.estado}
                </li>
                {empleadoLabel && (
                  <li>
                    <strong>Empleado:</strong> {empleadoLabel}
                  </li>
                )}
                {typeof selectedRouteSummary.distanciaKm === "number" && (
                  <li>
                    <strong>Distancia:</strong>{" "}
                    {selectedRouteSummary.distanciaKm.toFixed(2)} km
                  </li>
                )}
                {typeof selectedRouteSummary.duracionMin === "number" && (
                  <li>
                    <strong>Duración:</strong>{" "}
                    {selectedRouteSummary.duracionMin.toFixed(2)} min
                  </li>
                )}
                {selectedRouteSummary.profile && (
                  <li>
                    <strong>Perfil Mapbox:</strong>{" "}
                    {selectedRouteSummary.profile}
                  </li>
                )}
                {selectedRouteSummary.fechaProgramada && (
                  <li>
                    <strong>Programada:</strong>{" "}
                    {new Date(
                      selectedRouteSummary.fechaProgramada
                    ).toLocaleString()}
                  </li>
                )}
              </ul>
            )}
          </section>
        )}

        {currentRoute?.rutaPedidos.length ? (
          <section className="sidebar__details">
            <h2>Paradas ({currentRoute.rutaPedidos.length})</h2>
            <ol className="stops-list">
              {currentRoute.rutaPedidos.map((pedido) => (
                <li key={pedido.idRutaPedido}>
                  <span className="stop-order">#{pedido.secuencia}</span>
                  <span>
                    Pedido {pedido.idPedido}
                    <br />
                    <small>{pedido.direccionResumen}</small>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {detailError && <p className="sidebar__error">{detailError}</p>}
      </aside>

      <main className="map-panel">
        {detailLoading && <p className="map-panel__status">Cargando ruta...</p>}
        {!detailLoading && !currentRoute && (
          <p className="map-panel__status">
            {routes.length
              ? "Selecciona una ruta para visualizar el recorrido"
              : "No hay rutas cargadas todavía"}
          </p>
        )}
        {!detailLoading && currentRoute && (
          <RouteMap
            key={currentRoute.idRuta}
            geometry={currentRoute.geometry}
            origenLat={currentRoute.origenLat}
            origenLng={currentRoute.origenLng}
            rutaPedidos={currentRoute.rutaPedidos}
          />
        )}
      </main>
    </div>
  );
}
