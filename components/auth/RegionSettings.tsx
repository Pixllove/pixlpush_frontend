'use client';

import { useEffect, useMemo, useState } from 'react';
import { Alert, Autocomplete, Box, Button, FormControlLabel, Skeleton, Stack, Switch, TextField, Typography } from '@mui/material';
import { PublicRounded, ScheduleRounded } from '@mui/icons-material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentUser } from '@/hooks/auth/use-current-user';
import { useLocalPricing } from '@/hooks/use-local-pricing';
import { authApi, authKeys } from '@/lib/auth/api';
import { canonicalZone, countryTimezones, getDeviceTimezone, getUse24HourTime, modernZone, offsetLabel, primaryTimezone, setTimezoneOverride, setUse24HourTime, zoneInCountry } from '@/lib/timezone';
import { analyticsErrorCategory, trackNamedWebsiteEvent, trackProfileAction } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

/** ISO 3166-1 alpha-2 codes; names come from the browser in the viewer's language. */
const COUNTRY_CODES = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ ' +
  'DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ ' +
  'OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'
).split(' ');

const flag = (code: string) => String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0)));

/// Browsers still report some zones by their old names; people know the new ones.
const MODERN_CITY: Record<string, string> = { Calcutta: 'Kolkata', Kiev: 'Kyiv', Godthab: 'Nuuk', Ponape: 'Pohnpei', Truk: 'Chuuk', Saigon: 'Ho Chi Minh', Katmandu: 'Kathmandu', Rangoon: 'Yangon', 'Buenos Aires': 'Buenos Aires', Asmera: 'Asmara' };

interface Country { code: string; name: string }
interface Zone { id: string; city: string; region: string; offset: string; minutes: number }

function useCountries(language: string): Country[] {
  return useMemo(() => {
    const names = new Intl.DisplayNames(language, { type: 'region' });
    return COUNTRY_CODES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name, language));
  }, [language]);
}

const minutesOf = (offset: string) => {
  const m = offset.match(/UTC([+-])(\d{2}):(\d{2})/);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
};

const toZone = (id: string, now: Date): Zone => {
  const offset = offsetLabel(now, id);
  const [region, ...rest] = id.split('/');
  const city = (rest.at(-1) ?? id).replace(/_/g, ' ');
  return { id, offset, minutes: minutesOf(offset), region: rest.length ? region : 'Other', city: MODERN_CITY[city] ?? city };
};

/** Every zone the browser knows, one entry per canonical zone. */
function useZones(): Zone[] {
  return useMemo(() => {
    const now = new Date();
    const ids = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? [getDeviceTimezone(), 'UTC'];
    const unique = Array.from(new Set(ids.map(canonicalZone)));
    return unique.map((id) => toZone(id, now)).sort((a, b) => a.region.localeCompare(b.region) || a.minutes - b.minutes || a.city.localeCompare(b.city));
  }, []);
}

const zoneLabel = (zone: Zone) => `(${zone.offset}) ${zone.city}`;

/** Live clock in a zone, refreshed every 30 seconds. */
function useClock(timeZone: string | null, language: string, use24HourTime: boolean) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(id); }, []);
  if (!timeZone) return null;
  try {
    return new Intl.DateTimeFormat(language, { timeZone, weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: !use24HourTime }).format(now);
  } catch { return null; }
}

/**
 * Profile section: country/region and the time zone dates are shown in.
 * As in Slack and Google: the zone follows the device by default; picking a
 * country whose time differs from the device switches to that country's zone
 * (and says so), and a mismatch is never left silent.
 */
export default function RegionSettings() {
  const { language, t } = useTranslation();
  const { account, isLoading } = useCurrentUser();
  const detectedCountry = useLocalPricing().data?.country ?? null;
  const queryClient = useQueryClient();
  const countries = useCountries(language);
  const zones = useZones();
  const device = canonicalZone(getDeviceTimezone());

  const [country, setCountry] = useState<string | null>(null);
  const [auto, setAuto] = useState(true);
  const [zone, setZone] = useState<string | null>(null);
  const [use24HourTime, setUse24HourTimeState] = useState(() => getUse24HourTime());
  const [savedUse24HourTime, setSavedUse24HourTime] = useState(() => getUse24HourTime());
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!account) return;
    setCountry(account.country ?? null);
    setAuto(account.timezoneAuto !== false);
    setZone(account.timezone ? canonicalZone(account.timezone) : device);
    const savedTimeFormat = getUse24HourTime();
    setUse24HourTimeState(savedTimeFormat);
    setSavedUse24HourTime(savedTimeFormat);
    setNotice(null);
  }, [account, device]);
  // First visit: suggest the country from the visitor's IP; it is saved only when they confirm.
  const suggested = !account?.country && !country && detectedCountry ? detectedCountry : null;
  const shownCountry = country ?? suggested;
  const countryName = (code: string | null) => countries.find((c) => c.code === code)?.name ?? code ?? '';
  const inCountry = useMemo(() => new Set(countryTimezones(shownCountry)), [shownCountry]);

  const effectiveZone = auto ? device : zone;
  const clock = useClock(effectiveZone, language, use24HourTime);
  const zoneOf = (id: string | null) => (id ? zones.find((z) => z.id === canonicalZone(id)) ?? toZone(id, new Date()) : null);
  // Automatic zone, but the device is outside the chosen country: say so and offer the country's time.
  const mismatch = auto && shownCountry && !zoneInCountry(device, shownCountry) ? primaryTimezone(shownCountry) : null;

  /** Picking a country moves the zone to that country's, unless the device is already there. */
  const chooseCountry = (code: string | null) => {
    trackNamedWebsiteEvent('profile_country_selection_changed', { has_selection: Boolean(code) });
    setCountry(code); save.reset(); setNotice(null);
    if (!code) return;
    const current = auto ? device : zone ?? device;
    if (zoneInCountry(current, code)) return;
    const main = primaryTimezone(code);
    if (!main) return;
    setAuto(false); setZone(main);
    const many = countryTimezones(code).length > 1;
    setNotice(t('dashboard.account.timeZoneSetNotice', {
      country: countryName(code),
      zone: zoneLabel(zoneOf(main)!),
      multiple: many ? ` ${t('dashboard.account.multipleTimeZones', { country: countryName(code) })}` : '',
    }));
  };

  const useCountryTime = () => {
    if (!mismatch) return;
    trackNamedWebsiteEvent('profile_country_time_selected');
    setAuto(false); setZone(mismatch); save.reset();
    setNotice(null);
  };

  const dirty = Boolean(account) && (
    (shownCountry ?? null) !== (account?.country ?? null)
    || auto !== (account?.timezoneAuto !== false)
    || (!auto && zone !== (account?.timezone ? canonicalZone(account.timezone) : null))
    || use24HourTime !== savedUse24HourTime
  );

  const save = useMutation({
    mutationFn: () => authApi.updatePreferences({ country: shownCountry, timezoneAuto: auto, timezone: modernZone((auto ? device : zone) ?? device) }),
    onMutate: () => { trackProfileAction('save_region_preferences', 'started'); trackNamedWebsiteEvent('profile_region_save_started', { timezone_mode: auto ? 'automatic' : 'manual' }); },
    onSuccess: ({ account: saved }) => {
      trackProfileAction('save_region_preferences', 'succeeded');
      trackNamedWebsiteEvent('profile_region_save_succeeded');
      setTimezoneOverride(saved.timezoneAuto ? null : saved.timezone ?? null);
      setUse24HourTime(use24HourTime);
      setSavedUse24HourTime(use24HourTime);
      queryClient.setQueryData(authKeys.currentUser(), (current: unknown) => current && typeof current === 'object' ? { ...current, account: saved } : current);
    },
    onError: (cause) => { trackProfileAction('save_region_preferences', 'failed', { error_category: analyticsErrorCategory(cause) }); trackNamedWebsiteEvent('profile_region_save_failed', { error_category: analyticsErrorCategory(cause) }); },
  });

  const selectedCountry = countries.find((c) => c.code === shownCountry) ?? null;
  const deviceZone = zoneOf(device);
  // The chosen country's zones come first, under the country's name.
  const groupOf = (option: Zone) => (inCountry.has(option.id) ? t('dashboard.account.timeZonesInCountry', { country: countryName(shownCountry) }) : option.region);
  const zoneOptions = useMemo(() => [...zones.filter((z) => inCountry.has(z.id)), ...zones.filter((z) => !inCountry.has(z.id))], [zones, inCountry]);

  return (
    <section className="pp-profile-section" aria-labelledby="region-settings-title">
      <div>
        <Typography variant="h3" id="region-settings-title">{t('dashboard.account.countryTimeZone')}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>
          {t('dashboard.account.countryTimeZoneDescription')}
        </Typography>
      </div>
      <Stack gap={2.5} sx={{ minWidth: 0 }}>
        {isLoading ? <Skeleton variant="rounded" height={56} /> : (
          <Autocomplete
            options={countries}
            value={selectedCountry}
            onChange={(_, value) => chooseCountry(value?.code ?? null)}
            getOptionLabel={(option) => option.name}
            isOptionEqualToValue={(a, b) => a.code === b.code}
            autoHighlight
            renderOption={({ key, ...props }, option) => (
              <Box component="li" key={key} {...props} sx={{ gap: 1.25 }}>
                <span aria-hidden>{flag(option.code)}</span>{option.name}
                <Typography component="span" color="text.secondary" fontSize="var(--fs-12)" sx={{ ml: 'auto' }}>{option.code}</Typography>
              </Box>
            )}
            renderInput={(params) => (
              <TextField
                {...params}
                label={t('dashboard.account.countryOrRegion')}
                helperText={suggested ? t('dashboard.account.detectedLocation') : undefined}
                InputProps={{ ...params.InputProps, startAdornment: selectedCountry ? <Box component="span" aria-hidden sx={{ pl: .5, pr: .25 }}>{flag(selectedCountry.code)}</Box> : <PublicRounded fontSize="small" sx={{ ml: .5, color: 'text.secondary' }} /> }}
              />
            )}
          />
        )}

        <Box>
          <FormControlLabel
            control={<Switch checked={auto} onChange={(event) => { trackNamedWebsiteEvent('profile_timezone_mode_changed', { mode: event.target.checked ? 'automatic' : 'manual' }); setAuto(event.target.checked); setNotice(null); save.reset(); }} />}
            label={t('dashboard.account.setTimeZoneAutomatically')}
          />
          <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ ml: 6, mt: -.5 }}>
            {auto ? t('dashboard.account.followsDevice', { zone: deviceZone ? zoneLabel(deviceZone) : device }) : t('dashboard.account.datesUseTimeZoneBelow')}
          </Typography>
        </Box>

        {mismatch && (
          <Alert severity="warning" data-testid="zone-mismatch" action={<Button color="inherit" size="small" onClick={useCountryTime} sx={{ whiteSpace: 'nowrap' }}>{t('dashboard.account.useCountryTime', { country: countryName(shownCountry) })}</Button>}>
            {t('dashboard.account.deviceNotInCountry', { city: deviceZone?.city ?? device, offset: deviceZone?.offset ?? '', country: countryName(shownCountry) })}
          </Alert>
        )}
        {notice && <Alert severity="info" onClose={() => setNotice(null)} data-testid="zone-notice">{notice}</Alert>}

        {isLoading ? <Skeleton variant="rounded" height={56} /> : (
          <Autocomplete
            options={zoneOptions}
            value={auto ? deviceZone : zoneOf(zone)}
            onChange={(_, value) => { setZone(value?.id ?? null); setNotice(null); save.reset(); }}
            disabled={auto}
            groupBy={groupOf}
            getOptionLabel={zoneLabel}
            filterOptions={(options, state) => {
              const q = state.inputValue.trim().toLowerCase();
              return q ? options.filter((o) => `${o.id} ${o.city} ${o.offset}`.toLowerCase().includes(q)) : options;
            }}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            autoHighlight
            renderOption={({ key, ...props }, option) => (
              <Box component="li" key={key} {...props} sx={{ justifyContent: 'space-between', gap: 1 }}>
                <span>{option.city}</span>
                <Typography component="span" color="text.secondary" fontSize="var(--fs-12)">{option.offset}</Typography>
              </Box>
            )}
            renderInput={(params) => (
              <TextField {...params} label={t('dashboard.account.timeZone')} placeholder={t('dashboard.account.searchCityOrOffset')}
                InputProps={{ ...params.InputProps, startAdornment: <ScheduleRounded fontSize="small" sx={{ ml: .5, color: 'text.secondary' }} /> }} />
            )}
          />
        )}

        <Box>
          <FormControlLabel
            control={<Switch checked={use24HourTime} onChange={(event) => { trackNamedWebsiteEvent('profile_time_format_changed', { format: event.target.checked ? '24-hour' : '12-hour' }); setUse24HourTimeState(event.target.checked); save.reset(); }} />}
            label={t('dashboard.account.twentyFourHourTime')}
          />
          <Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ ml: 6, mt: -.5 }}>
            {t('dashboard.account.timeFormatDescription')}
          </Typography>
        </Box>

        {clock && <Typography color="text.secondary" fontSize="var(--fs-13)" data-testid="local-time">{t('dashboard.account.localTime')} <b>{clock}</b></Typography>}
        {save.isSuccess && <Alert severity="success">{t('dashboard.account.countryTimeZoneSaved')}</Alert>}
        {save.isError && <Alert severity="error">{(save.error as { message?: string }).message ?? t('dashboard.account.saveError')}</Alert>}
        <Button variant="contained" data-firebase-button="save_region_preferences" data-firebase-event="save_region_preferences_clicked" data-firebase-section="profile" onClick={() => save.mutate()} disabled={!dirty || save.isPending || (!auto && !zone)} sx={{ alignSelf: 'flex-start' }}>
          {save.isPending ? t('dashboard.account.saving') : t('dashboard.account.saveChanges')}
        </Button>
      </Stack>
    </section>
  );
}
