"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Crosshair, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CITIES, defaultsForCountry, loadCities, loadCountries, type CalcMethod, type City, type Country, type MadhabId } from "@/lib/prayer";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** A collapsible, searchable single-choice list (country / city). */
function SearchList<T>({ label, valueLabel, placeholder, items, itemKey, itemLabel, itemHint, onPick, loading, error, selectedKey, disabled, max = 80 }: {
  label: string;
  valueLabel?: string;
  placeholder: string;
  items: T[];
  itemKey: (t: T) => string;
  itemLabel: (t: T) => string;
  itemHint?: (t: T) => string | undefined;
  onPick: (t: T) => void;
  loading?: boolean;
  error?: string | null;
  selectedKey?: string;
  disabled?: boolean;
  max?: number;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  const shown = useMemo(() => {
    const n = norm(q.trim());
    const hits = n ? items.filter((t) => norm(itemLabel(t)).includes(n) || norm(itemHint?.(t) ?? "").includes(n)) : items;
    return hits.slice(0, max);
  }, [q, items, itemLabel, itemHint, max]);
  return (
    <div className="space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-md border border-ink-muted bg-vellum px-3 text-start text-base text-ink disabled:opacity-50"
      >
        <span className={cn("truncate", !valueLabel && "text-ink-muted")}>{valueLabel || placeholder}</span>
        {loading ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />}
      </button>
      {open && (
        <div className="rounded-md border border-rule bg-vellum">
          <div className="flex items-center gap-2 border-b border-rule px-3">
            <Search className="size-4 shrink-0 text-ink-muted" />
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label.toLowerCase()}…`} aria-label={`Search ${label}`} className="h-11 w-full bg-transparent text-base text-ink outline-none placeholder:text-ink-muted" />
          </div>
          <ul role="listbox" aria-label={label} className="max-h-60 overflow-y-auto">
            {error && <li className="px-3 py-3 text-sm text-vermillion">{error}</li>}
            {!error && shown.length === 0 && <li className="px-3 py-3 text-sm text-ink-muted">{loading ? "Loading…" : "No match. Try another spelling."}</li>}
            {shown.map((t) => {
              const k = itemKey(t);
              const sel = k === selectedKey;
              return (
                <li key={k} role="option" aria-selected={sel}>
                  <button
                    type="button"
                    onClick={() => {
                      onPick(t);
                      setOpen(false);
                      setQ("");
                    }}
                    className={cn("flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-start text-[15px] hover:bg-track", sel && "font-semibold text-lapis")}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{itemLabel(t)}</span>
                      {itemHint?.(t) && <span className="block truncate text-xs text-ink-muted">{itemHint(t)}</span>}
                    </span>
                    {sel && <Check className="size-4 shrink-0" />}
                  </button>
                </li>
              );
            })}
            {!q && items.length > max && <li className="px-3 py-2 text-xs text-ink-muted">Showing the first {max}. Type to search all {items.length}.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

export interface PickedLocation {
  city: City;
  method: CalcMethod;
  madhab: MadhabId;
}

/** Country first, then the cities of that country (population 15,000+), or the device's own location. */
export function LocationPicker({ value, onChange }: { value: City | null; onChange: (p: PickedLocation) => void }) {
  const [countries, setCountries] = useState<Country[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [country, setCountry] = useState<Country | null>(null);
  const [loadingCountries, setLoadingCountries] = useState(true);
  const [loadingCities, setLoadingCities] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);

  useEffect(() => {
    let live = true;
    loadCountries()
      .then((c) => live && setCountries(c))
      .catch(() => live && setErr("Could not load the country list. Check your connection."))
      .finally(() => live && setLoadingCountries(false));
    return () => {
      live = false;
    };
  }, []);

  // the saved city's country becomes the starting selection
  const cc = value?.cc ?? CITIES.find((c) => c.id === value?.id)?.cc;
  useEffect(() => {
    if (!countries.length || country || !cc) return;
    const c = countries.find((x) => x.cc === cc);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (c) setCountry(c);
  }, [countries, cc, country]);

  useEffect(() => {
    if (!country) return;
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingCities(true);
    setErr(null);
    loadCities(country)
      .then((l) => live && setCities(l))
      .catch(() => live && setErr("Could not load the cities. Check your connection and try again."))
      .finally(() => live && setLoadingCities(false));
    return () => {
      live = false;
    };
  }, [country]);

  const pickCountry = (c: Country) => {
    setCountry(c);
    setCities([]);
  };
  const pickCity = (city: City) => onChange({ city, ...defaultsForCountry(city.cc) });

  const useDevice = () => {
    if (!navigator.geolocation) return setErr("This browser cannot share its location. Pick your city from the list.");
    setGeoBusy(true);
    setErr(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const region = (navigator.language.split("-")[1] ?? "").toUpperCase();
        onChange({ city: { id: `gps-${pos.coords.latitude.toFixed(2)}-${pos.coords.longitude.toFixed(2)}`, name: "My location", country: region || "Current location", cc: region || undefined, lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4), tz }, ...defaultsForCountry(region) });
        setGeoBusy(false);
      },
      () => {
        setGeoBusy(false);
        setErr("Location permission was not given. You can pick your city from the list instead.");
      },
      { timeout: 10000, maximumAge: 600000 },
    );
  };

  return (
    <div className="space-y-3">
      <SearchList
        label="Country"
        valueLabel={country?.name}
        placeholder="Choose your country"
        items={countries}
        itemKey={(c) => c.cc}
        itemLabel={(c) => c.name}
        onPick={pickCountry}
        selectedKey={country?.cc}
        loading={loadingCountries}
        max={300}
      />
      <SearchList
        label="City"
        valueLabel={value && (!country || value.cc === country.cc || !value.cc) ? [value.name, value.region && value.region !== value.name ? value.region : ""].filter(Boolean).join(", ") : undefined}
        placeholder={country ? `Choose a city in ${country.name}` : "Choose a country first"}
        items={cities}
        itemKey={(c) => c.id}
        itemLabel={(c) => c.name}
        itemHint={(c) => c.region}
        onPick={pickCity}
        selectedKey={value?.id}
        loading={loadingCities}
        disabled={!country}
        error={err}
      />
      <Button type="button" variant="outline" size="sm" onClick={useDevice} disabled={geoBusy}>
        {geoBusy ? <Loader2 className="me-1 size-4 animate-spin" /> : <Crosshair className="me-1 size-4" />} Use my current location
      </Button>
      <p className="text-xs text-ink-muted">Cities with 15,000+ people. Prayer times are worked out on your phone from the city&apos;s position. Bigger cities nearby are fine.</p>
    </div>
  );
}
