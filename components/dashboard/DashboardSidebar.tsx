'use client';

import {
  AddRounded, BarChartOutlined, BoltOutlined, ChevronLeftRounded, ChevronRightRounded, DescriptionOutlined, EmailOutlined, GroupsOutlined,
  HistoryOutlined, HomeOutlined, InsightsOutlined, NotificationsNoneOutlined, PeopleAltOutlined, PersonOutlineOutlined, SettingsOutlined, SpaceDashboardOutlined, SupportAgentOutlined, TuneOutlined, UnfoldMoreRounded, ChecklistRounded,
  MapOutlined, ExtensionOutlined, DynamicFormOutlined,
} from '@mui/icons-material';
import {
  Avatar, ButtonBase, Divider, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip, Typography,
} from '@mui/material';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useActiveProject, planLabel } from '@/hooks/projects/use-active-project';
import { firebaseApi, onboardingApi } from '@/lib/projects/api';
import { hasReadySendingDomain, onboardingPercentage, pushReadyOf } from '@/lib/onboarding';
import { listSendingDomains } from '@/lib/sending-domains/api';
import { useNotificationUnreadCount } from '@/hooks/notifications/use-notifications';
import { trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const groups = [
  {
    label: 'Workspace',
    items: [
      { label: 'Home', href: '/dashboard', icon: HomeOutlined },
      { label: 'Analytics', href: '/dashboard/analytics', icon: InsightsOutlined },
      { label: 'Users', href: '/dashboard/users', icon: PeopleAltOutlined },
      { label: 'Forms', href: '/dashboard/forms', icon: DynamicFormOutlined },
      { label: 'Email', href: '/dashboard/email', icon: EmailOutlined },
      { label: 'Push Notifications', href: '/dashboard/push', icon: BoltOutlined },
      { label: 'Journey Automations', href: '/dashboard/journeys', icon: InsightsOutlined },
    ],
  },
  {
    label: 'Project',
    items: [
      { label: 'Onboarding Guide', href: '/dashboard/onboarding', icon: ChecklistRounded },
      { label: 'SDK Integration Guide', href: '/dashboard/integrations/react-native/quickstart', icon: TuneOutlined },
      { label: 'Integrations', href: '/dashboard/integrations', icon: ExtensionOutlined },
      { label: 'Developer documentation', href: '/dashboard/developer-docs', icon: DescriptionOutlined },
      { label: 'Notifications', href: '/dashboard/notifications', icon: NotificationsNoneOutlined },
      { label: 'Ideas & Roadmap', href: '/dashboard/roadmap', icon: MapOutlined },
      { label: 'Billing & Usage', href: '/dashboard/billing', icon: BarChartOutlined },
      { label: 'Team & Access', href: '/dashboard/team', icon: GroupsOutlined },
      { label: 'Audit Logs', href: '/dashboard/audit-logs', icon: HistoryOutlined },
      { label: 'Project Settings', href: '/dashboard/settings', icon: SettingsOutlined },
      { label: 'Profile', href: '/dashboard/account', icon: PersonOutlineOutlined },
    ],
  },
];

export default function DashboardSidebar({ active, setActive, mobileOpen, collapsed, onToggleCollapse, onChangeProject, onOpenSupport, onCloseSupport, supportUnread = 0 }: {
  active: string;
  setActive: (value: string) => void;
  mobileOpen: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  /** A Project id, or `create` to start a new one. */
  onChangeProject: (value: string) => void;
  onOpenSupport: () => void;
  onCloseSupport: () => void;
  supportUnread?: number;
}) {
  const { t } = useTranslation();
  const { projects, active: activeProject, isPending } = useActiveProject();
  const unreadNotifications = useNotificationUnreadCount();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [clicked, setClicked] = useState<string | null>(null);
  const orderedProjects = useMemo(
    () => [...projects].sort((left, right) => {
      const leftIsDeactivated = left.status === 'deactivated';
      const rightIsDeactivated = right.status === 'deactivated';
      if (leftIsDeactivated === rightIsDeactivated) return 0;
      return leftIsDeactivated ? 1 : -1;
    }),
    [projects],
  );
  useEffect(() => setClicked(null), [active]);
  const onboarding = useQuery({
    queryKey: ['projects', activeProject?.id, 'onboarding'],
    queryFn: () => onboardingApi.get(activeProject!.id),
    enabled: Boolean(activeProject?.id),
    staleTime: 30_000,
  });
  const firebase = useQuery({
    queryKey: ['projects', activeProject?.id, 'firebase'],
    queryFn: () => firebaseApi.get(activeProject!.id),
    enabled: Boolean(activeProject?.id),
    staleTime: 30_000,
  });
  const sendingDomains = useQuery({
    queryKey: ['projects', 'sending-domains', activeProject?.id],
    queryFn: () => listSendingDomains(activeProject!.id),
    enabled: Boolean(activeProject?.id),
    staleTime: 30_000,
  });
  const current = clicked ?? active;
  const unreadNotificationCount = unreadNotifications.data?.count ?? 0;
  const projectName = activeProject?.name ?? (isPending ? 'Loading…' : 'No project');
  const projectPlan = activeProject
    ? activeProject.status === 'deactivated'
      ? `Deactivated${activeProject.recoveryUntil ? ` · restores ${formatShortDate(activeProject.recoveryUntil)}` : ''}`
      : activeProject.status === 'suspended' ? 'Suspended' : planLabel(activeProject)
    : 'Not set up yet';
  const onboardingPercent = !activeProject
    ? '0%'
    : onboarding.data && !onboarding.isPending && !firebase.isPending
      ? `${onboardingPercentage(onboarding.data, pushReadyOf(firebase.data), hasReadySendingDomain(sendingDomains.data))}%`
      : '…';
  const switchProject = (value: string, project?: (typeof projects)[number]) => {
    setMenu(null);
    if (value === 'create') {
      trackNamedWebsiteEvent('project_dropdown_create_clicked', {
        project_count: projects.length,
        source: 'sidebar_project_dropdown',
      });
      trackNamedWebsiteEvent('project_creation_requested', { source: 'sidebar_project_switcher' });
    } else {
      trackNamedWebsiteEvent('project_dropdown_item_clicked', {
        project_id: value,
        project_name: project?.name ?? 'unknown',
        project_status: project?.status ?? 'unknown',
        is_current: value === activeProject?.id ? 'yes' : 'no',
        source: 'sidebar_project_dropdown',
      });
      trackNamedWebsiteEvent('project_selection_requested', {
        project_id: value,
        project_count: projects.length,
        project_status: project?.status ?? 'unknown',
        source: 'sidebar_project_switcher',
      });
    }
    onChangeProject(value);
  };

  return (
    <aside className={`dashboard-sidebar${mobileOpen ? ' is-open' : ''}`} aria-label="PixlPush navigation">
      <header className="sidebar-brand">
        <Link className="sidebar-brand-lockup" href="/dashboard" aria-label="PixlPush home">
          <Image className="sidebar-brand-mark" src="/assets/site-icon.webp" alt="" aria-hidden="true" width={21} height={31} priority />
          <Image className="sidebar-brand-wordmark" src="/assets/logo-header.webp" alt="PixlPush" width={104} height={37} priority />
        </Link>
        <IconButton
          className="sidebar-collapse-toggle"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          aria-controls="dashboard-sidebar-navigation"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={onToggleCollapse}
          size="small"
        >
          {collapsed ? <ChevronRightRounded /> : <ChevronLeftRounded />}
        </IconButton>
      </header>

      <div className="sidebar-switch">
        <Tooltip title={collapsed && !menu ? `${projectName} · ${projectPlan}` : ''} placement="right">
          <ButtonBase
            className="sidebar-project"
            aria-label={`Project: ${projectName}. Switch project`}
            data-firebase-button="project_switcher"
            data-firebase-event="project_switcher_clicked"
            data-firebase-section="sidebar"
            aria-haspopup="menu"
            aria-expanded={Boolean(menu)}
            onClick={(event) => {
              trackNamedWebsiteEvent('project_switcher_opened', { project_id: activeProject?.id ?? 'none', project_count: projects.length, source: 'sidebar' });
              setMenu(event.currentTarget);
            }}
          >
            <Avatar className="sidebar-project-mark" src={activeProject?.logoUrl ?? undefined} aria-hidden="true">{activeProject ? activeProject.name.charAt(0) : '+'}</Avatar>
            <span className="sidebar-project-copy">
              <span className="sidebar-project-name">{projectName}</span>
              <span className="sidebar-project-meta">{projectPlan}</span>
            </span>
            <UnfoldMoreRounded className="sidebar-project-chevron" />
          </ButtonBase>
        </Tooltip>
        <Menu keepMounted anchorEl={menu} open={Boolean(menu)} onClose={(_event, reason) => { trackNamedWebsiteEvent('project_switcher_closed', { close_reason: reason, source: 'sidebar' }); setMenu(null); }} slotProps={{ paper: { sx: { minWidth: 220 } } }}>
          {orderedProjects.map((project) => (
            <MenuItem
              key={project.id}
              selected={project.id === activeProject?.id}
              data-firebase-button="project_switcher_item"
              data-firebase-event="project_dropdown_item_clicked"
              data-firebase-section="sidebar_project_dropdown"
              data-firebase-ignore="true"
              onClick={() => switchProject(project.id, project)}
            >
               <Avatar
                 src={project.logoUrl ?? undefined}
                 alt=""
                 aria-hidden="true"
                 sx={{ width: 28, height: 28, flex: '0 0 28px', fontSize: 12, borderRadius: 1 }}
               >
                 {project.name.charAt(0).toUpperCase()}
               </Avatar>
               <Typography component="span" variant="inherit" noWrap sx={{ minWidth: 0 }}>{project.name}</Typography>
               <Typography component="span" variant="caption" color={project.status === 'active' ? 'text.secondary' : 'error.main'} sx={{ ml: 'auto', pl: 2 }}>
                 {project.status === 'deactivated' ? 'Deactivated' : project.status === 'suspended' ? 'Suspended' : planLabel(project)}
               </Typography>
            </MenuItem>
          ))}
          {projects.length > 0 && <Divider />}
          <MenuItem
            data-firebase-button="create_project"
            data-firebase-event="project_dropdown_create_clicked"
            data-firebase-section="sidebar_project_dropdown"
            data-firebase-ignore="true"
            onClick={() => switchProject('create')}
          >
            <AddRounded fontSize="small" />Create project
          </MenuItem>
        </Menu>
      </div>

      <nav id="dashboard-sidebar-navigation" className="sidebar-navigation" aria-label="Primary navigation">
        {groups.map((group) => (
          <section className="sidebar-group" key={group.label} aria-label={group.label}>
            <p className="sidebar-kicker">{translateSidebarLabel(t, group.label)}</p>
            <List className="sidebar-list" disablePadding>
              {group.items.map(({ label, href, icon: Icon }) => {
                const selected = current === label;
                return (
                    <Tooltip key={label} title={collapsed ? translateSidebarLabel(t, label) : ''} placement="right">
                    <ListItemButton
                      component={Link}
                      href={href}
                      prefetch
                      className={`dashboard-nav${label === 'Onboarding Guide' ? ' onboarding-nav' : ''}${selected ? ' active' : ''}`}
                      selected={selected}
                      aria-current={selected ? 'page' : undefined}
                      aria-label={collapsed ? translateSidebarLabel(t, label) : undefined}
                      data-firebase-button={'dashboard_nav_' + label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}
                      data-firebase-event={sidebarEventName(label)}
                      data-firebase-section="sidebar"
                      onClick={() => {
                        setClicked(label);
                        setActive(label);
                        onCloseSupport();
                        if (label === 'Home') window.dispatchEvent(new Event('pixlpush:reset-home-chat'));
                      }}
                    >
                      <ListItemIcon className="dashboard-nav-icon"><Icon /></ListItemIcon>
                      <ListItemText className="dashboard-nav-label" primary={translateSidebarLabel(t, label)} />
                      {label === 'Onboarding Guide' && <span className="onboarding-nav-percent">{onboardingPercent}</span>}
                      {label === 'Notifications' && unreadNotificationCount > 0 && (
                        <span className="notifications-nav-count" aria-label={`${unreadNotificationCount} unread notifications`}>
                          {formatNotificationCount(unreadNotificationCount)}
                        </span>
                      )}
                    </ListItemButton>
                  </Tooltip>
                );
              })}
            </List>
          </section>
        ))}
      </nav>

      <div className="sidebar-support">
        <Tooltip title={collapsed ? translateSidebarLabel(t, 'Contact support') : ''} placement="right">
          <ListItemButton
            className={`dashboard-nav sidebar-support-link${current === 'Contact support' ? ' active' : ''}`}
            selected={current === 'Contact support'}
            onClick={() => { setClicked('Contact support'); setActive('Contact support'); onOpenSupport(); }}
            aria-current={current === 'Contact support' ? 'page' : undefined}
            aria-label={translateSidebarLabel(t, 'Contact support')}
            data-firebase-button="contact_support"
            data-firebase-event="contact_support_clicked"
            data-firebase-section="sidebar"
          >
            <ListItemIcon className="dashboard-nav-icon"><SupportAgentOutlined /></ListItemIcon>
            <ListItemText className="dashboard-nav-label" primary={translateSidebarLabel(t, 'Contact support')} />
            {supportUnread > 0 && <span className="support-nav-count" aria-label={`${supportUnread} unread support messages`}>{formatNotificationCount(supportUnread)}</span>}
          </ListItemButton>
        </Tooltip>
      </div>

    </aside>
  );
}

function translateSidebarLabel(t: (key: string) => string, label: string) {
  const keys: Record<string, string> = {
    Workspace: 'dashboard.nav.workspace',
    Project: 'dashboard.nav.project',
    Home: 'dashboard.nav.home',
    Analytics: 'dashboard.nav.analytics',
    Users: 'dashboard.nav.users',
    Forms: 'dashboard.nav.forms',
    Email: 'dashboard.nav.email',
    'Push Notifications': 'dashboard.nav.pushNotifications',
    'Journey Automations': 'dashboard.nav.journeyAutomations',
    'Onboarding Guide': 'dashboard.nav.onboardingGuide',
    'SDK Integration Guide': 'dashboard.nav.sdkIntegrationGuide',
    Integrations: 'dashboard.nav.integrations',
    'Developer documentation': 'dashboard.nav.developerDocumentation',
    Notifications: 'dashboard.nav.notifications',
    'Ideas & Roadmap': 'dashboard.nav.ideasRoadmap',
    'Billing & Usage': 'dashboard.nav.billingUsage',
    'Team & Access': 'dashboard.nav.teamAccess',
    'Audit Logs': 'dashboard.nav.auditLogs',
    'Project Settings': 'dashboard.nav.projectSettings',
    Profile: 'dashboard.nav.profile',
    'Contact support': 'dashboard.nav.contactSupport',
  };
  return t(keys[label] ?? label);
}

function sidebarEventName(label: string) {
  const names: Record<string, string> = {
    Home: 'home_tab_clicked',
    Analytics: 'analytics_tab_clicked',
    Users: 'users_tab_clicked',
    Forms: 'forms_tab_clicked',
    Email: 'email_tab_clicked',
    'Push Notifications': 'push_notifications_tab_clicked',
    'Journey Automations': 'journey_automations_tab_clicked',
    'Onboarding Guide': 'onboarding_guide_tab_clicked',
    'SDK Integration Guide': 'sdk_integration_guide_tab_clicked',
    Integrations: 'integrations_tab_clicked',
    'Developer documentation': 'developer_documentation_tab_clicked',
    Notifications: 'notifications_tab_clicked',
    'Ideas & Roadmap': 'ideas_roadmap_tab_clicked',
    'Billing & Usage': 'billing_usage_tab_clicked',
    'Team & Access': 'team_access_tab_clicked',
    'Audit Logs': 'audit_logs_tab_clicked',
    'Project Settings': 'project_settings_tab_clicked',
    Profile: 'profile_tab_clicked',
  };
  return names[label] ?? 'dashboard_navigation_clicked';
}

function formatNotificationCount(count: number): string {
  if (count > 999) return '999+';
  if (count > 99) return '99+';
  return String(count);
}

function formatShortDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'later' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

