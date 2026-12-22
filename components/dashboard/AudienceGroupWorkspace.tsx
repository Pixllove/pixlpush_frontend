"use client";

import { TableProgress, pagingBodySx } from "./TablePaging";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AddRounded,
  ArrowBackRounded,
  CloseRounded,
  EmailRounded,
  GroupsRounded,
  NotificationsActiveRounded,
  TimelineRounded,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  Alert,
  MenuItem,
  Select,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import PeopleAltOutlined from "@mui/icons-material/PeopleAltOutlined";
import EmptyState, { listEmpty } from "./EmptyState";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { audienceGroupsApi } from "@/lib/projects/api";
import { useActiveProject } from "@/hooks/projects/use-active-project";
import type { AudienceGroupSchema, UserEngagement } from "@/types/project";
import AudienceConditionFieldPicker from "./AudienceConditionFieldPicker";
import {
  appNotificationTokenFieldKey,
  appNotificationTokenFieldLabel,
  audienceEmptyOptionReason,
  audienceConditionLabel,
  audienceOptionDisplayLabel,
  audienceOptionLabel,
  audiencePickerFields,
  isNotificationRecencyField,
  isRuleComplete,
  localizedAudienceEmptyReason,
  localizedAudienceLabel,
  localizedAudienceOption,
  makeBlock,
  makeRule,
  notificationRecencyGermanSuffix,
  notificationRecencyPhrase,
  ruleHasInput,
  toBackendRules,
  type Block,
  type Rule,
  withAppNotificationTokenField,
} from "./audienceGroupRules";
import SearchField from "./SearchField";
import { formatUserDateTime } from "@/lib/timezone";
import {
  analyticsErrorCategory,
  trackNamedWebsiteEvent,
} from "@/lib/analytics/events";
import { useTranslation } from "@/components/i18n/LanguageProvider";
import type { ApiError } from "@/types/auth";

const filters = [
  "Email",
  "Email Action",
  "Last Email Notification",
  "Last Mobile Push Notification",
  "Last Web Push Notification",
  appNotificationTokenFieldLabel,
  "Push Notification",
  "Push Notification Action",
  "Current Lifecycle Segment",
  "Historical Lifecycle Segment",
  "Journey Automation",
  "Audience Group",
  "Country",
  "Account Status",
  "User Type",
  "Created Date",
];
const operators: Record<string, string[]> = {
  "Email Action": ["Sent", "Opened", "Not opened", "Clicked", "Not clicked"],
  "Push Notification Action": ["Sent", "Clicked", "Not clicked"],
  Country: ["Is", "Is not"],
  "User Type": ["Is", "Is not"],
  "Account Status": ["Is", "Is not"],
  "Current Lifecycle Segment": ["Is", "Is not"],
  "Historical Lifecycle Segment": ["Is", "Is not"],
  "Audience Group": ["Is", "Is not"],
  "Journey Automation": ["Is", "Is not"],
  Email: ["Is available", "Is not available"],
  "Push Notification": ["Is available", "Is not available"],
  [appNotificationTokenFieldLabel]: ["Is available", "Is not available"],
  "Last Email Notification": ["In the last", "More than"],
  "Last Mobile Push Notification": ["In the last", "More than"],
  "Last Web Push Notification": ["In the last", "More than"],
  "Created Date": ["Is", "Before", "After"],
};
const values: Record<string, string[]> = {
  Country: [
    "Canada",
    "United States",
    "United Kingdom",
    "Australia",
    "Germany",
  ],
  "User Type": ["Premium", "Free", "Trial"],
  "Account Status": ["Active", "Unconfirmed", "Deleted"],
  "Current Lifecycle Segment": [
    "New users",
    "Onboarding complete",
    "Paid customers",
    "At-risk / inactive",
  ],
  "Audience Group": [
    "At-risk customers",
    "Premium subscribers",
    "New users · 7 days",
  ],
  "Email Action": ["Sent", "Opened", "Not opened", "Clicked", "Not clicked"],
  "Push Notification Action": ["Sent", "Clicked", "Not clicked"],
};

const backendField: Record<string, string> = {
  Email: "email",
  "Current Lifecycle Segment": "lifecycleSegmentId",
  Country: "country",
  Region: "region",
  "Preferred Language": "preferredLanguage",
  Platform: "platform",
  "Push Enabled": "pushEnabled",
  "Email Available": "emailAvailable",
  "Last Active": "lastActiveAt",
  "Last Email Notification": "lastEmailNotification",
  "Last Mobile Push Notification": "lastMobilePushNotification",
  "Last Web Push Notification": "lastWebPushNotification",
  [appNotificationTokenFieldLabel]: appNotificationTokenFieldKey,
};
const backendOperator: Record<string, string> = {
  Is: "equals",
  "Is not": "not_equals",
  Contains: "contains",
  "Is available": "exists",
  "Is not available": "not_exists",
  "In the last": "within_days",
  More: "greater_than",
  "More than": "not_within_days",
  "Exclude users notified in the last X days": "exclude_in_last_days",
};
const uiField: Record<string, string> = Object.fromEntries(
  Object.entries(backendField).map(([label, field]) => [field, label]),
);
const uiOperator: Record<string, string> = Object.fromEntries(
  Object.entries(backendOperator).map(([label, operator]) => [operator, label]),
);

export default function AudienceGroupWorkspace({
  groupId,
}: {
  groupId: string;
}) {
  const { language } = useTranslation();
  const german = language === "de";
  const text = (english: string, germanText: string) =>
    german ? germanText : english;
  const router = useRouter();
  const searchParams = useSearchParams();
  const { active } = useActiveProject();
  const [audienceRefreshPending, setAudienceRefreshPending] = useState(false);
  const [memberPage, setMemberPage] = useState(1);
  const [memberCursors, setMemberCursors] = useState<Array<string | null>>([
    null,
  ]);
  const memberCursor = memberCursors[memberPage - 1] ?? null;
  const membersQueryKey = useMemo(
    () =>
      [
        "projects",
        "audience-groups",
        active?.id,
        groupId,
        "members",
      ] as const,
    [active?.id, groupId],
  );
  useEffect(() => {
    setMemberPage(1);
    setMemberCursors([null]);
  }, [active?.id, groupId]);
  const groupQuery = useQuery({
    queryKey: ["projects", "audience-groups", active?.id, groupId],
    queryFn: () => audienceGroupsApi.get(active!.id, groupId),
    enabled: Boolean(active?.id),
    refetchInterval: (query) => {
      const status = query.state.data?.refreshStatus;
      return audienceRefreshPending || status === "queued" || status === "running"
        ? 2000
        : false;
    },
  });
  const engagementQuery = useQuery({
    queryKey: ["projects", "audience-groups", active?.id, groupId, "engagement"],
    queryFn: () => audienceGroupsApi.engagement(active!.id, groupId),
    enabled: Boolean(active?.id),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const membersQuery = useQuery({
    queryKey: [...membersQueryKey, { limit: 50, cursor: memberCursor }],
    queryFn: () =>
      audienceGroupsApi.members(active!.id, groupId, {
        limit: 50,
        cursor: memberCursor,
      }),
    enabled: Boolean(active?.id),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  useEffect(() => {
    const status = groupQuery.data?.refreshStatus;
    if (status === "failed") setAudienceRefreshPending(false);
  }, [groupQuery.data?.refreshStatus]);
  useEffect(() => {
    if (!audienceRefreshPending) return;
    const timeout = window.setTimeout(
      () => setAudienceRefreshPending(false),
      60_000,
    );
    return () => window.clearTimeout(timeout);
  }, [audienceRefreshPending]);
  const schemaQuery = useQuery({
    queryKey: [
      "projects",
      "audience-groups",
      active?.id,
      "schema",
      "users-audience-groups",
    ],
    queryFn: () =>
      audienceGroupsApi.schema(active!.id, {
        surface: "users-audience-groups",
      }),
    enabled: Boolean(active?.id),
    // Keep the client freshness window aligned with the backend's 45-second
    // project/surface schema cache so new event and attribute options appear
    // promptly after backend invalidation.
    staleTime: 45_000,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: false,
  });
  // Use cached schema immediately and refresh it in the background. This
  // avoids blanking the condition picker whenever the cache becomes stale.
  const schemaLoading = schemaQuery.isPending && !schemaQuery.data;
  const schema = schemaQuery.data
    ? withAppNotificationTokenField(schemaQuery.data)
    : undefined;
  const queryClient = useQueryClient();
  useEffect(() => {
    if (
      !audienceRefreshPending ||
      groupQuery.data?.refreshStatus !== "completed"
    )
      return;
    setAudienceRefreshPending(false);
    void queryClient.invalidateQueries({
      queryKey: membersQueryKey,
      refetchType: "active",
    });
    void queryClient.invalidateQueries({
      queryKey: [
        "projects",
        "audience-groups",
        active?.id,
        groupId,
        "engagement",
      ],
      refetchType: "active",
    });
  }, [
    active?.id,
    audienceRefreshPending,
    groupId,
    groupQuery.data?.refreshStatus,
    membersQueryKey,
    queryClient,
  ]);
  const saveConditions = useMutation({
    mutationFn: () =>
      audienceGroupsApi.update(active!.id, groupId, {
        name: groupQuery.data?.name,
        description: groupQuery.data?.description ?? undefined,
        rules: blocks.some((block) =>
          block.rules.some((rule) => rule.filter && rule.operator),
        )
          ? toBackendRules(blocks, schema)
          : null,
      }),
    onSuccess: (result) => {
      trackNamedWebsiteEvent("audience_group_conditions_save_succeeded", {
        group_id: groupId,
        condition_count: conditionCount,
      });
      queryClient.setQueryData(
        ["projects", "audience-groups", active?.id, groupId],
        (current: typeof result | undefined) =>
          current ? { ...current, ...result } : result,
      );
      const refreshQueued =
        result.refreshStatus === "queued" || result.refreshStatus === "running";
      setAudienceRefreshPending(refreshQueued);
      setMemberPage(1);
      setMemberCursors([null]);
      queryClient.invalidateQueries({
        queryKey: ["projects", "audience-groups", active?.id, groupId],
      });
      queryClient.invalidateQueries({
        queryKey: membersQueryKey,
        refetchType: refreshQueued ? "none" : "active",
      });
      queryClient.invalidateQueries({
        queryKey: [
          "projects",
          "audience-groups",
          active?.id,
          groupId,
          "engagement",
        ],
        refetchType: refreshQueued ? "none" : "active",
      });
      queryClient.invalidateQueries({
        queryKey: [
          "projects",
          "audience-groups",
          active?.id,
          groupId,
          "engagement",
        ],
      });
      queryClient.invalidateQueries({
        queryKey: ["projects", "audience-groups", active?.id],
      });
    },
    onError: (cause) =>
      trackNamedWebsiteEvent("audience_group_conditions_save_failed", {
        group_id: groupId,
        error_category: analyticsErrorCategory(cause),
      }),
  });
  useEffect(() => {
    type RawCondition = {
      field?: string;
      operator?: string;
      value?: string | string[];
      conditions?: RawCondition[];
    };
    const rules = groupQuery.data?.rules as
      | { operator?: "AND" | "OR"; conditions?: RawCondition[] }
      | null
      | undefined;
    if (!rules?.conditions?.length) return;
    const toUiRule = (
      condition: RawCondition,
      blockIndex: number,
      index: number,
    ): Rule => {
      const nestedFields = condition.conditions
        ?.map((item) => item.field)
        .filter(Boolean);
      if (
        condition.conditions?.length === 2 &&
        nestedFields?.includes("fcmToken") &&
        nestedFields.includes("apnsToken")
      ) {
        return {
          id: blockIndex * 100 + index + 1,
          filter: appNotificationTokenFieldKey,
          operator:
            condition.operator === "AND" ? "not_available" : "available",
          value: "",
        };
      }
      return {
        id: blockIndex * 100 + index + 1,
        filter: condition.field ?? "",
        operator: condition.operator ?? "",
        value: Array.isArray(condition.value)
          ? condition.value.join(",")
          : (condition.value ?? ""),
      };
    };
    const sourceBlocks = rules.conditions[0]?.conditions
      ? rules.conditions.flatMap((condition) =>
          condition.conditions ? [condition.conditions] : [],
        )
      : rules.operator === "OR"
        ? rules.conditions.map((condition) => [condition])
        : [rules.conditions];
    const mappedBlocks = sourceBlocks.map((conditions, blockIndex) => ({
      id: blockIndex + 1,
      rules: conditions.map((condition, index) =>
        toUiRule(condition, blockIndex, index),
      ),
    }));
    setBlocks(mappedBlocks.length ? mappedBlocks : [makeBlock(1, 1)]);
    setNextId(rules.conditions.length + 1);
  }, [groupQuery.data]);
  const title =
    groupQuery.data?.name ??
    decodeURIComponent(groupId)
      .replace(/-/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  const [blocks, setBlocks] = useState<Block[]>([makeBlock(1, 1)]);
  const [nextId, setNextId] = useState(2);
  const [query, setQuery] = useState("");
  const conditionCount = blocks.reduce(
    (sum, block) => sum + block.rules.length,
    0,
  );
  const incompleteConditions = blocks.reduce(
    (sum, block) =>
      sum +
      block.rules.filter(
        (rule) => ruleHasInput(rule) && !isRuleComplete(rule, schema),
      ).length,
    0,
  );
  const incompleteRecencyCondition = blocks.some((block) =>
    block.rules.some(
      (rule) =>
        ruleHasInput(rule) &&
        !isRuleComplete(rule, schema) &&
        isNotificationRecencyField(
          schema?.fields.find(
            (field) => field.key === rule.filter || field.label === rule.filter,
          ) ?? rule.filter,
        ),
    ),
  );
  const saveError = saveConditions.error as Partial<ApiError> | null;
  const saveErrorMessage =
    saveError?.code === "WORKER_RESOURCE_LIMIT"
      ? text(
          "The condition was not saved because refreshing this audience group exceeded the server resource limit. Your selected condition is still in the editor; please retry after the audience refresh is fixed.",
          "Die Bedingung wurde nicht gespeichert, weil die Aktualisierung dieser Zielgruppe das Server-Ressourcenlimit überschritten hat. Deine Auswahl ist weiterhin im Editor vorhanden. Bitte versuche es erneut, sobald die Aktualisierung behoben ist.",
        )
      : saveError?.message ||
        text(
          "Could not save conditions. Check that at least one valid condition is selected.",
          "Bedingungen konnten nicht gespeichert werden. Prüfe, ob mindestens eine gültige Bedingung ausgewählt ist.",
        );
  const updateRule = (
    blockId: number,
    ruleId: number,
    field: keyof Rule,
    value: string,
  ) => {
    if (field === "filter")
      trackNamedWebsiteEvent("audience_group_condition_field_changed", {
        group_id: groupId,
        field_key: value,
      });
    if (field === "operator")
      trackNamedWebsiteEvent("audience_group_condition_operator_changed", {
        group_id: groupId,
        operator: value,
      });
    setBlocks((current) =>
      current.map((block) =>
        block.id !== blockId
          ? block
          : {
              ...block,
              rules: block.rules.map((rule) =>
                rule.id !== ruleId
                  ? rule
                  : {
                      ...rule,
                      [field]: value,
                      ...(field === "filter"
                        ? {
                            operator: isNotificationRecencyField(value)
                              ? "exclude_in_last_days"
                              : "",
                            value: "",
                          }
                        : field === "operator"
                          ? { value: "" }
                          : {}),
                    },
              ),
            },
      ),
    );
  };
  const maxConditions = 10;
  const notifyConditionLimit = () => {
    if (typeof window !== "undefined")
      window.alert(
        text(
          "Maximum 10 conditions can be added.",
          "Es können maximal 10 Bedingungen hinzugefügt werden.",
        ),
      );
  };
  const addAnd = (blockId: number) => {
    if (conditionCount >= maxConditions) {
      notifyConditionLimit();
      return;
    }
    setBlocks((current) =>
      current.map((block) =>
        block.id === blockId
          ? { ...block, rules: [...block.rules, makeRule(nextId)] }
          : block,
      ),
    );
    trackNamedWebsiteEvent("audience_group_condition_added", {
      group_id: groupId,
      logic: "and",
    });
    setNextId((value) => value + 1);
  };
  const addOr = () => {
    if (conditionCount >= maxConditions) {
      notifyConditionLimit();
      return;
    }
    setBlocks((current) => [...current, makeBlock(current.length + 1, nextId)]);
    trackNamedWebsiteEvent("audience_group_condition_added", {
      group_id: groupId,
      logic: "or",
    });
    setNextId((value) => value + 1);
  };
  const removeRule = (blockId: number, ruleId: number) => {
    trackNamedWebsiteEvent("audience_group_condition_removed", {
      group_id: groupId,
    });
    setBlocks((current) =>
      current
        .map((block) =>
          block.id === blockId
            ? {
                ...block,
                rules: block.rules.filter((rule) => rule.id !== ruleId),
              }
            : block,
        )
        .filter((block) => block.rules.length),
    );
  };
  const users = membersQuery.data?.members ?? [];
  const filteredUsers = users.filter((user) =>
    `${user.externalUserId ?? ""} ${user.name ?? ""} ${user.email ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const matchingUserCount = query.trim()
    ? filteredUsers.length
    : (groupQuery.data?.memberCount ?? users.length);
  const refreshInProgress =
    audienceRefreshPending ||
    groupQuery.data?.refreshStatus === "queued" ||
    groupQuery.data?.refreshStatus === "running";
  const refreshFailed = groupQuery.data?.refreshStatus === "failed";
  const openUser = (userId: string) => {
    trackNamedWebsiteEvent("audience_group_member_opened", {
      group_id: groupId,
    });
    router.push(`/dashboard/users/${userId}?tab=groups`);
  };
  return (
    <Stack gap={2} className="audience-group-workspace">
      <Button
        startIcon={<ArrowBackRounded />}
        onClick={() => {
          trackNamedWebsiteEvent("audience_group_back_clicked", {
            group_id: groupId,
          });
          router.push(
            `/dashboard/users?tab=${searchParams.get("tab") || "groups"}`,
          );
        }}
        className="group-back-button"
      >
        {text("Back to audience groups", "Zurück zu den Zielgruppen")}
      </Button>
      <Card className="group-title-card">
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {text("Audience group", "Zielgruppe")}
        </Typography>
        <Typography variant="h3" component="h1">
          {groupQuery.isLoading ? <Skeleton width={180} /> : title}
        </Typography>
      </Card>
      <Card className="group-section-card">
        <Typography variant="h3">
          {text("Group conditions", "Gruppenbedingungen")}
        </Typography>
        <Typography color="text.secondary" fontSize="var(--fs-12)">
          {text(
            "Build the audience using filters for user data, lifecycle, and engagement.",
            "Erstelle die Zielgruppe mit Filtern für Nutzerdaten, Lifecycle und Interaktion.",
          )}
        </Typography>
        {refreshInProgress && (
          <Alert severity="info" sx={{ mt: 1.5 }}>
            {text(
              "Updating users and engagement data for this audience…",
              "Nutzer- und Interaktionsdaten für diese Zielgruppe werden aktualisiert…",
            )}
          </Alert>
        )}
        {refreshFailed && (
          <Alert severity="error" sx={{ mt: 1.5 }}>
            {groupQuery.data?.refreshError ||
              text(
                "The conditions were saved, but the audience refresh failed. Users and engagement data may be outdated.",
                "Die Bedingungen wurden gespeichert, aber die Aktualisierung der Zielgruppe ist fehlgeschlagen. Nutzer- und Interaktionsdaten können veraltet sein.",
              )}
          </Alert>
        )}
        <Stack gap={1.5} sx={{ mt: 2 }}>
          <Box className="condition-groups">
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="flex-start"
              sx={{ px: 1, pb: 1 }}
            >
              <Box>
                <Typography fontWeight={600}>
                  {blocks.length > 1
                    ? text(
                        "Match any of these conditions",
                        "Eine beliebige dieser Bedingungen erfüllen",
                      )
                    : text(
                        "Match all of these conditions",
                        "Alle diese Bedingungen erfüllen",
                      )}
                </Typography>
                <Typography color="text.secondary" fontSize="var(--fs-12)">
                  {text("Conditions joined with", "Bedingungen verknüpft mit")}{" "}
                  <strong>{blocks.length > 1 ? "OR" : "AND"}</strong>
                </Typography>
              </Box>
              <Chip
                label={blocks.length > 1 ? "OR" : "AND"}
                className="condition-logic-chip"
                size="small"
              />
            </Stack>
            {blocks.map((block, index) => (
              <Fragment key={block.id}>
                <Box className="condition-block">
                  <Stack gap={1.2} className="condition-block-inner">
                    {block.rules.map((rule) => (
                      <ConditionRow
                        key={rule.id}
                        rule={rule}
                        schema={schema}
                        schemaLoading={schemaLoading}
                        german={german}
                        onChange={(field, value) =>
                          updateRule(block.id, rule.id, field, value)
                        }
                        onRemove={() => removeRule(block.id, rule.id)}
                      />
                    ))}
                    <Button
                      size="small"
                      startIcon={<AddRounded />}
                      onClick={() => addAnd(block.id)}
                      className="condition-add-button"
                    >
                      AND
                    </Button>
                  </Stack>
                </Box>
                {index < blocks.length - 1 && (
                  <Box className="condition-or-divider">
                    <span>OR</span>
                  </Box>
                )}
              </Fragment>
            ))}
            <Button
              size="small"
              startIcon={<AddRounded />}
              onClick={addOr}
              className="condition-add-button condition-add-or"
            >
              OR
            </Button>
          </Box>
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
        >
          <Typography color="text.secondary" fontSize="var(--fs-12)">
            {conditionCount} / {maxConditions}{" "}
            {text("conditions", "Bedingungen")}
          </Typography>
          <Box textAlign="right">
            {incompleteConditions > 0 && (
              <Typography
                color="error"
                fontSize="var(--fs-12)"
                sx={{ mb: 0.5 }}
              >
                {incompleteRecencyCondition
                  ? text(
                      "Enter a positive whole number of days for the selected notification condition.",
                      "Gib eine positive ganze Anzahl von Tagen für die ausgewählte Benachrichtigungsbedingung ein.",
                    )
                  : text(
                      "Choose an operator and required value, or complete/remove the incomplete condition.",
                      "Wähle einen Operator und einen erforderlichen Wert oder vervollständige/entferne die unvollständige Bedingung.",
                    )}
              </Typography>
            )}
            <Button
              variant="contained"
              disabled={
                saveConditions.isPending ||
                groupQuery.isLoading ||
                schemaLoading ||
                incompleteConditions > 0
              }
              onClick={() => {
                trackNamedWebsiteEvent(
                  "audience_group_conditions_save_submitted",
                  { group_id: groupId, condition_count: conditionCount },
                );
                saveConditions.mutate();
              }}
            >
              {saveConditions.isPending ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                text("Save conditions", "Bedingungen speichern")
              )}
            </Button>
            {saveConditions.isError && (
              <Typography
                color="error"
                fontSize="var(--fs-12)"
                sx={{ mt: 0.5 }}
              >
                {saveErrorMessage}
              </Typography>
            )}
          </Box>
        </Stack>
      </Card>
      <EngagementCard
        german={german}
        data={engagementQuery.data ?? groupQuery.data?.engagement}
      />
      <Card className="group-section-card users-in-group">
        <Typography variant="h3">
          {text("Users in this group", "Nutzer in dieser Zielgruppe")}
        </Typography>
        <Divider sx={{ mx: -2.5, mt: 2 }} />
        <Stack
          direction={{ xs: "column", md: "row" }}
          justifyContent="space-between"
          gap={1.2}
          sx={{ mt: 2 }}
        >
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={text(
              "Search users by name or email",
              "Nutzer nach Name oder E-Mail suchen",
            )}
          />
          <Typography
            color="text.secondary"
            fontSize="var(--fs-12)"
            sx={{ alignSelf: "center" }}
          >
            {matchingUserCount}{" "}
            {text(
              "users currently match these conditions.",
              "Nutzer erfüllen derzeit diese Bedingungen.",
            )}
          </Typography>
        </Stack>
        <Box sx={{ overflowX: "auto", mt: 1.5, position: "relative" }}>
          <TableProgress show={membersQuery.isFetching && !membersQuery.isLoading} />
          <Table size="small">
            <TableHead>
              <TableRow>
                {[
                  ["User", "Nutzer"],
                  ["Email", "E-Mail"],
                  ["Status", "Status"],
                  ["Last active", "Zuletzt aktiv"],
                  ["Entered", "Beigetreten"],
                ].map(([label, germanLabel]) => (
                  <TableCell key={label}>{text(label, germanLabel)}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody sx={pagingBodySx(membersQuery.isFetching && !membersQuery.isLoading)}>
              {membersQuery.isLoading
                ? Array.from({ length: 4 }, (_, index) => (
                    <TableRow key={`member-skeleton-${index}`}>
                      <TableCell colSpan={5}>
                        <Skeleton variant="text" />
                      </TableCell>
                    </TableRow>
                  ))
                : filteredUsers.map((user) => (
                    <TableRow
                      key={user.id}
                      hover
                      tabIndex={0}
                      className="group-user-row"
                      onClick={() => openUser(user.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ")
                          openUser(user.id);
                      }}
                    >
                      <TableCell>
                        <Typography fontSize="var(--fs-12)" fontWeight={500}>
                          {user.name || user.externalUserId || user.id}
                        </Typography>
                      </TableCell>
                      <TableCell>{user.email || "—"}</TableCell>
                      <TableCell>
                        <Chip
                          label={text("Member", "Mitglied")}
                          size="small"
                          className="active-chip"
                        />
                      </TableCell>
                      <TableCell>
                        {user.lastActiveAt
                          ? formatUserDateTime(user.lastActiveAt)
                          : text("Never", "Nie")}
                      </TableCell>
                      <TableCell>
                        {formatUserDateTime(user.enteredAt)}
                      </TableCell>
                    </TableRow>
                  ))}
              {!membersQuery.isLoading && filteredUsers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} sx={{ borderBottom: 0 }}>
                    <EmptyState
                      size="compact"
                      {...listEmpty({
                        icon: <PeopleAltOutlined />,
                        noun: german ? "Nutzer" : "users",
                        description: text(
                          "Users appear here once they match this group’s conditions.",
                          "Nutzer werden hier angezeigt, sobald sie diese Bedingungen erfüllen.",
                        ),
                        search: query,
                        onClear: () => setQuery(""),
                        error:
                          membersQuery.isError &&
                          text(
                            "Could not load users",
                            "Nutzer konnten nicht geladen werden",
                          ),
                        onRetry: () => membersQuery.refetch(),
                      })}
                    />
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            sx={{ mt: 1.5 }}
          >
            <Typography color="text.secondary" fontSize="var(--fs-12)">
              {text(`Page ${memberPage} · 50 users per page`, `Seite ${memberPage} · 50 Nutzer pro Seite`)}
            </Typography>
            <Stack direction="row" gap={1}>
              <Button
                size="small"
                variant="outlined"
                disabled={memberPage === 1 || membersQuery.isFetching}
                onClick={() => setMemberPage((page) => Math.max(1, page - 1))}
              >
                {text("Previous", "Zurück")}
              </Button>
              <Button
                size="small"
                variant="contained"
                disabled={!membersQuery.data?.nextCursor || membersQuery.isFetching}
                onClick={() => {
                  const nextCursor = membersQuery.data?.nextCursor;
                  if (!nextCursor) return;
                  setMemberCursors((cursors) => [
                    ...cursors.slice(0, memberPage),
                    nextCursor,
                  ]);
                  setMemberPage((page) => page + 1);
                }}
              >
                {text("Next", "Weiter")}
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Card>
    </Stack>
  );
}

/** ISO 639-1 language codes used for the App Language audience condition. */
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const allLanguages =
  `aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu`
    .split(" ")
    .map((code) => ({ key: code, label: languageNames.of(code) ?? code }))
    .filter(
      (option, index, options) =>
        options.findIndex((item) => item.label === option.label) === index,
    )
    .sort((a, b) => a.label.localeCompare(b.label));

function ConditionRow({
  rule,
  schema,
  schemaLoading,
  german,
  onChange,
  onRemove,
}: {
  rule: Rule;
  schema?: AudienceGroupSchema;
  schemaLoading: boolean;
  german: boolean;
  onChange: (field: keyof Rule, value: string) => void;
  onRemove: () => void;
}) {
  const field = schema?.fields.find(
    (item) => item.key === rule.filter || item.label === rule.filter,
  );
  const condition = field?.conditions.find(
    (item) => item.key === rule.operator || item.label === rule.operator,
  );
  const fallbackField = field?.label ?? rule.filter;
  const fallbackOperators = operators[fallbackField] ?? ["Is"];
  const valueConfig = condition?.value;
  const isCountry = rule.filter === "country" || rule.filter === "Country";
  const isLanguage =
    rule.filter === "language" ||
    rule.filter === "preferredLanguage" ||
    rule.filter === "App Language";
  const schemaOptions = Array.isArray(valueConfig?.options)
    ? valueConfig.options
    : undefined;
  const options =
    isLanguage && schemaOptions?.length
      ? schemaOptions.map((option) => ({
          ...option,
          label: localizedAudienceOption(
            audienceOptionLabel(field, option, german),
            german,
          ),
        }))
      : schemaOptions;
  const optionBacked =
    isLanguage || isCountry || Array.isArray(valueConfig?.options);
  const emptyReason = localizedAudienceEmptyReason(
    valueConfig?.emptyReason ?? audienceEmptyOptionReason(field),
    german,
  );
  const noValue = valueConfig?.type === "none";
  const multiple = Boolean(valueConfig?.multiple && options?.length);
  const selectedValues = multiple
    ? rule.value
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
    : rule.value;
  const isNotificationRecency = isNotificationRecencyField(
    field ?? rule.filter,
  );
  const selectableFields = audiencePickerFields(
    schema?.fields ?? [],
    rule.filter,
  ).filter((item) => !item.deprecated || item.key === rule.filter);
  return (
    <Stack
      direction={{ xs: "column", md: "row" }}
      gap={1}
      className="condition-row-card"
    >
      <AudienceConditionFieldPicker
        fields={schema ? selectableFields : []}
        value={rule.filter}
        onChange={(value) => onChange("filter", value)}
        loading={schemaLoading}
        disabled={!schema}
      />
      {rule.filter && !isNotificationRecency && (
        <Select
          size="small"
          displayEmpty
          value={rule.operator}
          onChange={(event) => onChange("operator", event.target.value)}
        >
          <MenuItem value="">
            {german ? "Operator auswählen" : "Choose an operator"}
          </MenuItem>
          {schema
            ? (field?.conditions ?? []).map((item) => (
                <MenuItem key={item.key} value={item.key}>
                  {audienceConditionLabel(
                    field ?? rule.filter,
                    item.key,
                    item.label,
                    german,
                  )}
                </MenuItem>
              ))
            : fallbackOperators.map((item) => (
                <MenuItem key={item} value={backendOperator[item] ?? item}>
                  {localizedAudienceLabel(item, german)}
                </MenuItem>
              ))}
        </Select>
      )}
      {isNotificationRecency ? (
        <Stack
          direction="row"
          alignItems="center"
          gap={{ xs: 0.7, md: 0.85 }}
          sx={{
            flex: { xs: "1 1 100%", md: "1 1 auto" },
            minWidth: 0,
            flexWrap: { xs: "wrap", md: "nowrap" },
            marginLeft: { xs: 0, md: "auto" },
            justifyContent: { xs: "flex-start", md: "flex-end" },
          }}
        >
          <Typography component="span" whiteSpace="nowrap">
            {german
              ? "Nutzer ausschließen, die in den letzten"
              : notificationRecencyPhrase(field ?? rule.filter)}
          </Typography>
          <TextField
            size="small"
            type="number"
            inputProps={{
              min: 1,
              step: 1,
              inputMode: "numeric",
              "aria-label": german
                ? `${field?.label ?? "Benachrichtigung"} Tage`
                : `${field?.label ?? "Notification"} days`,
            }}
            value={rule.value}
            onChange={(event) => onChange("value", event.target.value)}
            error={Boolean(rule.value) && !/^[1-9]\d*$/.test(rule.value.trim())}
            className="condition-recency-days"
            sx={{
              width: { xs: 120, md: 82 },
              flex: { xs: "1 1 120px", md: "0 0 82px" },
            }}
          />
          <Typography component="span">
            {german
              ? `Tagen ${notificationRecencyGermanSuffix(field ?? rule.filter)}`
              : "days"}
          </Typography>
        </Stack>
      ) : (
        rule.operator &&
        !noValue &&
        (!schema || !field || !condition ? (
          <Select
            size="small"
            disabled
            value=""
            displayEmpty
            inputProps={{
              "aria-label": german
                ? "Bedingungswert wird geladen"
                : "Condition value loading",
            }}
          >
            <MenuItem value="">
              {german ? "Wert auswählen" : "Choose a value"}
            </MenuItem>
          </Select>
        ) : optionBacked && !options?.length ? (
          <Stack sx={{ flex: 1, minWidth: 0 }}>
            <Select size="small" disabled value="" displayEmpty>
              <MenuItem value="">
                {german ? "Keine Werte verfügbar" : "No values available"}
              </MenuItem>
            </Select>
            <Typography
              color="text.secondary"
              fontSize="0.72rem"
              sx={{ mt: 0.35 }}
            >
              {emptyReason}
            </Typography>
          </Stack>
        ) : options?.length ? (
          <Select
            size="small"
            displayEmpty
            multiple={multiple}
            value={selectedValues}
            onChange={(event) => {
              const next = Array.isArray(event.target.value)
                ? event.target.value
                : [event.target.value];
              onChange("value", next.join(","));
            }}
            renderValue={(selected) => {
              const values = Array.isArray(selected) ? selected : [selected];
              const labels = values
                .map((value) =>
                  audienceOptionDisplayLabel(field, options, value, german),
                )
                .filter(Boolean);
              return labels.length
                ? labels.join(", ")
                : german
                  ? "Wert auswählen"
                  : "Choose a value";
            }}
          >
            <MenuItem value="">
              {german ? "Wert auswählen" : "Choose a value"}
            </MenuItem>
            {options.map((option) => (
              <MenuItem key={option.key} value={option.key}>
                {localizedAudienceOption(option.label, german)}
              </MenuItem>
            ))}
          </Select>
        ) : (
          <TextField
            size="small"
            type={
              valueConfig?.type === "integer"
                ? "number"
                : valueConfig?.type === "date"
                  ? "date"
                  : "text"
            }
            placeholder={german ? "Wert eingeben" : "Enter a value"}
            value={rule.value}
            onChange={(event) => onChange("value", event.target.value)}
          />
        ))
      )}
      <Button
        aria-label={german ? "Bedingung entfernen" : "Remove condition"}
        onClick={onRemove}
        className="condition-remove-button"
      >
        <CloseRounded fontSize="small" />
      </Button>
    </Stack>
  );
}

function EngagementCard({
  german,
  data,
}: {
  german: boolean;
  data?: Omit<UserEngagement, "sdkEvents">;
}) {
  const email = data?.email;
  const push = data?.push;
  const text = (english: string, germanText: string) =>
    german ? germanText : english;
  const count = (value: number | undefined) =>
    value === undefined ? "—" : value.toLocaleString();
  const rate = (value: number | undefined) =>
    value === undefined ? "—" : `${value}%`;
  const metric = (Icon: typeof EmailRounded, label: string, value: string) => (
    <Card className="group-metric">
      <Icon fontSize="small" />
      <Typography color="text.secondary" fontSize="var(--fs-12)">
        {label}
      </Typography>
      <Typography fontSize="var(--fs-16)" fontWeight={600}>
        {value}
      </Typography>
    </Card>
  );
  return (
    <Card className="group-section-card">
      <Typography variant="h3">{text("Engagement", "Interaktion")}</Typography>
      <Typography color="text.secondary" fontSize="var(--fs-12)">
        {text(
          "Email and push notification performance for this audience group.",
          "E-Mail- und Push-Benachrichtigungsleistung für diese Zielgruppe.",
        )}
      </Typography>
      <Grid container spacing={1.2} sx={{ mt: 1 }}>
        {metric(
          EmailRounded,
          text("Emails sent", "Gesendete E-Mails"),
          count(email?.sent),
        )}
        {metric(
          EmailRounded,
          text("Emails opened", "Geöffnete E-Mails"),
          count(email?.opened),
        )}
        {metric(
          GroupsRounded,
          text("Pushes sent", "Gesendete Push-Nachrichten"),
          count(push?.sent),
        )}
        {metric(
          NotificationsActiveRounded,
          text("Pushes clicked", "Angeklickte Push-Nachrichten"),
          count(push?.clicked),
        )}
      </Grid>
      <Grid container spacing={1.5} sx={{ mt: 1 }}>
        <Grid item xs={12} md={6}>
          <Box className="group-engagement-panel">
            <Typography fontWeight={600}>
              {text("Email engagement", "E-Mail-Interaktion")}
            </Typography>
            {[
              `${text("Open rate", "Öffnungsrate")}|${rate(email?.openRate)}`,
              `${text("Click rate", "Klickrate")}|${rate(email?.clickRate)}`,
              `${text("Delivery rate", "Zustellrate")}|${rate(email?.deliveryRate)}`,
              `${text("Bounce rate", "Unzustellbarkeitsrate")}|${rate(email?.bounceRate)}`,
              `${text("Unsubscribe rate", "Abmelderate")}|${rate(email?.unsubscribeRate)}`,
              `${text("Spam complaint rate", "Spam-Beschwerderate")}|${rate(email?.complaintRate)}`,
            ].map((row) => (
              <MetricRow key={row} value={row} />
            ))}
          </Box>
        </Grid>
        <Grid item xs={12} md={6}>
          <Box className="group-engagement-panel">
            <Typography fontWeight={600}>
              {text("Push engagement", "Push-Interaktion")}
            </Typography>
            {[
              `${text("Sent", "Gesendet")}|${count(push?.sent)}`,
              `${text("Delivered", "Zugestellt")}|${count(push?.delivered)}`,
              `${text("Failed", "Fehlgeschlagen")}|${count(push?.failed)}`,
              `${text("Click rate", "Klickrate")}|${rate(push?.clickRate)}`,
              `${text("No token", "Kein Token")}|${rate(push?.noTokenRate)}`,
            ].map((row) => (
              <MetricRow key={row} value={row} />
            ))}
          </Box>
        </Grid>
      </Grid>
    </Card>
  );
}
function MetricRow({ value }: { value: string }) {
  const [label, amount] = value.split("|");
  return (
    <Stack
      direction="row"
      justifyContent="space-between"
      className="group-metric-row"
    >
      <Typography fontSize="var(--fs-12)">{label}</Typography>
      <Typography fontSize="var(--fs-12)" fontWeight={500}>
        {amount}
      </Typography>
    </Stack>
  );
}
