import { reportApplicationError } from "../../services/applicationErrors.ts";
import { Box, Button, Chip, Paper, Stack, TextField, Typography } from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import {
  OperationalEmptyState,
  OperationalErrorState,
  OperationalLoading,
  OperationalPermissionState,
  OperationalUnavailableState
} from "../admin/OperationalStates";
import { classifyFirestoreFailure } from "../../services/firestoreErrors";
import { formatSiteDate } from "../../services/siteDateFormat";
import { loadParentEventConsentLinks, watchParentEventChanges } from "../../services/parentEvents";
import type { ParentEventConsentLink } from "../../services/parentEvents";
import ParentEventGallerySection from "./ParentEventGallerySection";

type Props = { memberIds: string[]; sections: string[]; consentFlowsEnabled: boolean };



export default function ParentEventConsentSection({ memberIds, sections, consentFlowsEnabled }: Props) {
  const [events, setEvents] = useState<ParentEventConsentLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [search, setSearch] = useState("");
  const [retryVersion, setRetryVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let stop = () => {};
    if (!consentFlowsEnabled) {
      setEvents([]);
      setLoading(false);
      setError("");
      setPermissionDenied(false);
      return () => { cancelled = true; };
    }
    const load = async () => {
      stop();
      setLoading(true);
      setError("");
      setPermissionDenied(false);
      try {
        const loaded = await loadParentEventConsentLinks(memberIds, sections);
        if (!cancelled) {
          setEvents(loaded);
          stop = watchParentEventChanges(loaded, () => {
            if (!cancelled) {setEvents([]); void load();}
          });
        }
      } catch (loadError) {
        const failedOperation = loadError && typeof loadError === "object" && "parentEventOperation" in loadError
          ? Reflect.get(loadError, "parentEventOperation") : undefined;
        const errorReport = reportApplicationError(loadError, {
          area: "ParentEventConsentSection",
          operation: typeof failedOperation === "string" ? failedOperation : "Unable to load parent event consent links",
          userMessage: "Unable to load upcoming event consent requests. Please retry."
        });
        if (!cancelled) {
          setPermissionDenied(classifyFirestoreFailure(loadError) === "permission");
          setError(errorReport.userMessage);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; stop(); };
  }, [consentFlowsEnabled, memberIds, sections, retryVersion]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? events.filter((event) =>
          [event.title, event.section, event.eventType, event.location, event.description]
            .join(" ")
            .toLowerCase()
            .includes(query)
        )
      : events;
  }, [events, search]);

  const retry = () => setRetryVersion((value) => value + 1);

  let eventConsentContent;
  if (loading) {
    eventConsentContent = <OperationalLoading minHeight={120} label="Loading upcoming event consent requests" />;
  } else if (error && permissionDenied) {
    eventConsentContent = (
      <OperationalPermissionState
        title="Event consent access restricted"
        actionLabel="Retry"
        onAction={retry}
        testId="parent-event-consent-permission"
      >
        {error}
      </OperationalPermissionState>
    );
  } else if (error) {
    eventConsentContent = (
      <OperationalErrorState
        title="Unable to load event consent"
        actionLabel="Retry"
        onAction={retry}
        testId="parent-event-consent-error"
      >
        {error}
      </OperationalErrorState>
    );
  } else if (sections.length === 0) {
    eventConsentContent = (
      <OperationalUnavailableState title="Event consent unavailable">
        No linked Scout section is available for this account yet.
      </OperationalUnavailableState>
    );
  } else if (events.length === 0) {
    eventConsentContent = (
      <OperationalEmptyState title="No upcoming consent requests">
        There are no upcoming consent requests for your linked sections at the moment.
      </OperationalEmptyState>
    );
  } else {
    eventConsentContent = (
      <Stack spacing={2}>
        <TextField
          fullWidth
          label="Search event consent"
          placeholder="Event, section or location"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          slotProps={{ htmlInput: { "data-testid": "parent-event-consent-search" } }}
        />
        <Typography variant="body2" color="text.secondary" role="status" aria-live="polite">
          Showing {visible.length} of {events.length} upcoming consent request{events.length === 1 ? "" : "s"}.
        </Typography>
        <Box
          sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" }, gap: 2 }}
          data-testid="parent-event-consent-tiles"
        >
          {visible.map((event) => (
            <Paper
              key={event.token}
              component="article"
              variant="outlined"
              sx={{
                p: { xs: 2, sm: 2.5 },
                borderTopWidth: 4,
                borderTopColor: "secondary.main",
                overflowWrap: "anywhere"
              }}
              data-testid={`parent-event-consent-tile-${event.token}`}
            >
              <Typography variant="h6" component="h3" color="secondary" sx={{ fontWeight: 800, mb: 0.75 }}>
                {event.title}
              </Typography>
              <Stack direction="row" spacing={0.75} useFlexGap sx={{
                flexWrap: "wrap",
                "& .MuiChip-root": { height: "auto", minHeight: 24, maxWidth: "100%" },
                "& .MuiChip-label": { whiteSpace: "normal" }
              }}>
                <Chip size="small" label={event.section} />
                {event.eventType && <Chip size="small" label={event.eventType} />}
                <Chip size="small" color="warning" label="Consent required" />
              </Stack>
              <Typography sx={{ mt: 1, fontWeight: 700 }}>
                {formatSiteDate(event.startDate)}{event.endDate && event.endDate !== event.startDate ? ` to ${formatSiteDate(event.endDate)}` : ""}
              </Typography>
              {event.location && <Typography color="text.secondary">{event.location}</Typography>}
              {event.meetingPoint && <Typography variant="body2" sx={{ mt: 1 }}><strong>Meeting:</strong> {event.meetingPoint}</Typography>}
              {event.returnDetails && <Typography variant="body2"><strong>Return:</strong> {event.returnDetails}</Typography>}
              {event.description && (
                <Box component="details">
                  <Box component="summary" sx={{
                    py: 1.25,
                    minHeight: 44,
                    boxSizing: "border-box",
                    cursor: "pointer",
                    color: "secondary.main",
                    fontWeight: 700,
                    "&:focus-visible": { outline: "2px solid", outlineOffset: 2 }
                  }}>
                    Event details
                  </Box>
                  <Typography sx={{ whiteSpace: "pre-wrap", mb: 1 }}>{event.description}</Typography>
                </Box>
              )}
              <Button
                component={Link}
                to={`/event-consent/${event.token}`}
                state={{ fromParentPortal: true }}
                variant="contained"
                color="success"
                sx={{ mt: 1, minHeight: 44, maxWidth: "100%" }}
              >
                Complete Event Consent
              </Button>
            </Paper>
          ))}
        </Box>
        {visible.length === 0 && (
          <OperationalEmptyState>No event consent requests match that search.</OperationalEmptyState>
        )}
      </Stack>
    );
  }

  return (
    <Stack spacing={4}>
      {consentFlowsEnabled && eventConsentContent}
      <Box id="parent-event-galleries" sx={{ scrollMarginTop: 24 }}>
        <Typography variant="h5" color="secondary" sx={{ mb: 2, fontWeight: 800 }}>Event Galleries</Typography>
        <ParentEventGallerySection sections={sections} />
      </Box>
    </Stack>
  );
}
