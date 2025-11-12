import { useEffect, useRef, useState } from "react";
import mapboxgl, { LngLatBounds, Marker } from "mapbox-gl";
import type { LngLatLike } from "mapbox-gl";
import polyline from "@mapbox/polyline";
import "mapbox-gl/dist/mapbox-gl.css";

mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

type RutaPedido = {
  idRutaPedido: number;
  idPedido: number;
  secuencia: number;
  lat: number;
  lng: number;
  direccionResumen: string;
};

type RouteMapProps = {
  geometry: string | null;
  origenLat: number;
  origenLng: number;
  rutaPedidos: RutaPedido[];
};

const ROUTE_SOURCE_ID = "route-line";
const ROUTE_LAYER_ID = "route-layer";

export function RouteMap({
  geometry,
  origenLat,
  origenLng,
  rutaPedidos,
}: RouteMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const [mapLoaded, setMapLoaded] = useState(false);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (!mapboxgl.accessToken) {
      console.error("Falta configurar VITE_MAPBOX_TOKEN");
      return;
    }

    if (mapRef.current) return;

    const map = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [origenLng, origenLat],
      zoom: 12,
    });

    mapRef.current = map;

    map.on("error", (event) => {
      if ((event as { error?: unknown }).error) {
        console.error("Mapbox GL reportó un error", event);
      }
    });

    map.on("load", () => {
      map.addControl(
        new mapboxgl.NavigationControl({ visualizePitch: true }),
        "top-right"
      );
      setMapLoaded(true);
    });

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      setMapLoaded(false);
    };
  }, [origenLat, origenLng]);

  useEffect(() => {
    if (!mapRef.current || !mapLoaded) return;

    const map = mapRef.current;

    let decodedRoute: Array<[number, number]> = [];
    if (geometry) {
      try {
        decodedRoute = (
          polyline
            // Mapbox optimized routes use polyline6 precision; decoding with 6 keeps the line aligned.
            .decode(geometry, 6) as Array<[number, number]>
        ).map(([lat, lng]: [number, number]) => [lng, lat] as [number, number]);
        if (!decodedRoute.length) {
          console.warn("Ruta decodificada sin coordenadas", geometry);
        }
      } catch (error) {
        console.error(
          "No se pudo decodificar la geometría recibida",
          error,
          geometry
        );
      }
    }

    const pointsForBounds = decodedRoute.length
      ? decodedRoute
      : [
          [origenLng, origenLat],
          ...rutaPedidos.map(
            (pedido) => [pedido.lng, pedido.lat] as [number, number]
          ),
        ];

    if (decodedRoute.length) {
      const source = map.getSource(ROUTE_SOURCE_ID) as
        | mapboxgl.GeoJSONSource
        | undefined;
      const data = {
        type: "Feature" as const,
        geometry: {
          type: "LineString" as const,
          coordinates: decodedRoute,
        },
        properties: {},
      };

      if (source) {
        source.setData(data);
      } else if (map.isStyleLoaded()) {
        map.addSource(ROUTE_SOURCE_ID, {
          type: "geojson",
          data,
        });

        map.addLayer({
          id: ROUTE_LAYER_ID,
          type: "line",
          source: ROUTE_SOURCE_ID,
          layout: {
            "line-cap": "round",
            "line-join": "round",
          },
          paint: {
            "line-color": "#2563eb",
            "line-width": 5,
            "line-opacity": 0.8,
          },
        });
      } else {
        map.once("styledata", () => {
          const lateSource = map.getSource(ROUTE_SOURCE_ID) as
            | mapboxgl.GeoJSONSource
            | undefined;
          if (lateSource) {
            lateSource.setData(data);
          }
        });
      }
    }

    if (pointsForBounds.length) {
      const [firstPoint] = pointsForBounds;
      const bounds = pointsForBounds.reduce(
        (acc, coord) => acc.extend(coord as LngLatLike),
        new LngLatBounds(firstPoint as LngLatLike, firstPoint as LngLatLike)
      );
      map.fitBounds(bounds, { padding: 40, duration: 500 });
    } else {
      map.setCenter([origenLng, origenLat]);
      map.setZoom(13);
    }

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    const originMarker = new Marker({ color: "#16a34a" })
      .setLngLat([origenLng, origenLat])
      .setPopup(new mapboxgl.Popup().setText("Origen"))
      .addTo(map);
    markersRef.current.push(originMarker);

    rutaPedidos
      .slice()
      .sort((a, b) => a.secuencia - b.secuencia)
      .forEach((pedido) => {
        const marker = new Marker({ color: "#ef4444" })
          .setLngLat([pedido.lng, pedido.lat])
          .setPopup(
            new mapboxgl.Popup({ offset: 12 }).setHTML(
              `<strong>#${pedido.secuencia} · Pedido ${pedido.idPedido}</strong><br/>${pedido.direccionResumen}`
            )
          )
          .addTo(map);
        markersRef.current.push(marker);
      });

    map.resize();
    window.setTimeout(() => map.resize(), 50);

    const canvas = map.getCanvas();
    const rect = canvas.getBoundingClientRect();
    console.log("Map canvas size", {
      width: canvas.width,
      height: canvas.height,
      rectWidth: rect.width,
      rectHeight: rect.height,
    });
  }, [geometry, mapLoaded, origenLat, origenLng, rutaPedidos]);

  return (
    <div
      ref={mapContainerRef}
      className="route-map-container"
      style={{
        width: "100%",
        height: "100%",
        minHeight: "500px",
        borderRadius: "10px",
        overflow: "hidden",
        position: "relative",
      }}
    />
  );
}
