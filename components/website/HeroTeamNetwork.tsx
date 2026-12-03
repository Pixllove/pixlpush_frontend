import { Box, Typography } from '@mui/material';
import { useTranslation } from '@/components/i18n/LanguageProvider';

const team = [
  {
    name: 'Ben',
    roleKey: 'benRole',
    image: '/assets/agent-avatar-ben-v4.webp',
    className: 'ben',
  },
  {
    name: 'Nova',
    roleKey: 'novaRole',
    image: '/assets/agent-avatar-nova-v4.webp',
    className: 'nova',
  },
  {
    name: 'Anna',
    roleKey: 'annaRole',
    image: '/assets/agent-avatar-anna-v3.webp',
    className: 'anna',
  },
];

export default function HeroTeamNetwork() {
  const { t } = useTranslation();
  return (
    <Box className="hero-team-network" aria-label={t('site.hero.team.ariaLabel')}>
      <Box className="hero-team-heading">
        <Typography component="p" className="hero-team-eyebrow hero-push-accent">{t('site.hero.team.heading')}</Typography>
      </Box>

      <svg className="hero-team-connectors" viewBox="0 0 600 470" aria-hidden="true">
        <path className="hero-team-line hero-team-line-ben" d="M300 108 L105 330" />
        <path className="hero-team-line hero-team-line-nova" d="M300 108 L300 365" />
        <path className="hero-team-line hero-team-line-anna" d="M300 108 L495 330" />
        <path className="hero-team-pulse hero-team-pulse-ben" d="M300 108 L105 330" />
        <path className="hero-team-pulse hero-team-pulse-nova" d="M300 108 L300 365" />
        <path className="hero-team-pulse hero-team-pulse-anna" d="M300 108 L495 330" />
      </svg>

      <Box className="hero-team-max hero-team-node">
        <Typography component="p" className="hero-team-name">Max</Typography>
        <Typography component="p" className="hero-team-role">{t('site.hero.team.maxRole')}</Typography>
        <Box className="hero-team-avatar hero-team-avatar-max">
          <Box component="img" src="/assets/agent-avatar-max-v4.webp" alt="Max" />
        </Box>
      </Box>

      {team.map((agent) => (
        <Box key={agent.name} className={`hero-team-agent hero-team-node ${agent.className}`}>
          <Box className="hero-team-avatar">
            <Box component="img" src={agent.image} alt={agent.name} />
          </Box>
          <Typography component="p" className="hero-team-name">{agent.name}</Typography>
          <Typography component="p" className="hero-team-role">{t(`site.hero.team.${agent.roleKey}`)}</Typography>
        </Box>
      ))}
    </Box>
  );
}
