'use client';

import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { ArrowBackRounded, ArrowForwardRounded, AutoAwesomeRounded, AutoGraphRounded, CardGiftcardRounded, EmailRounded, FavoriteRounded, GroupsRounded, MailRounded, ShoppingBagRounded } from '@mui/icons-material';
import { Box, Button, Card, Grid, Stack, Typography } from '@mui/material';
import journeyTemplateHero from '../../assets/email-journey-template-hero.webp';
import { trackNamedWebsiteEvent } from '@/lib/analytics/events';
import { useTranslation } from '@/components/i18n/LanguageProvider';
import { journeyText } from './journeyI18n';

const templates = [
  ['Welcome new subscribers', 'Greet people when they join and guide them to their first action.', 'Welcome', GroupsRounded, '#1eac5f'],
  ['Win back inactive users', 'Reach subscribers who stopped opening and bring them back gently.', 'Winback', FavoriteRounded, '#e5a43a'],
  ['Premium offer follow-up', 'Send a focused sequence after someone clicks a premium offer.', 'Promotion', CardGiftcardRounded, '#4775de'],
  ['Abandoned checkout', 'Remind shoppers to finish checkout with a short recovery path.', 'E-commerce', ShoppingBagRounded, '#e45d6a'],
] as const;

export default function JourneyCreateWorkspace() {
  const router = useRouter();
  const { language } = useTranslation();
  const german = language === 'de';
  const jt = (value: string) => journeyText(value, german);
  const openBuilder = (template?: string) => {
    trackNamedWebsiteEvent('journey_builder_opened', { source: template ? 'template' : 'blank', template_selected: Boolean(template) });
    router.push(`/dashboard/journeys/builder${template ? `?template=${encodeURIComponent(template)}` : ''}`);
  };
  return <Stack gap={2.5} className="journey-create-page" data-firebase-editor="journey">
    <Stack direction="row" alignItems="center" gap={1}><Button startIcon={<ArrowBackRounded />} onClick={() => { trackNamedWebsiteEvent('journey_creation_cancelled', { step_name: 'starting_point' }); router.push('/dashboard/journeys'); }} sx={{ color: '#64748b', textTransform: 'none' }}>{jt('Back to journeys')}</Button><Typography color="text.secondary" fontSize="var(--fs-12)">{jt('/ Create journey')}</Typography></Stack>
    <Card className="journey-create-hero"><Grid container alignItems="stretch"><Grid item xs={12} lg={6}><Stack justifyContent="center" sx={{ height: '100%', p: { xs: 3, md: 5 } }}><Box className="journey-create-icon"><MailRounded /></Box><Typography color="#4775de" fontSize="var(--fs-12)" fontWeight={500} sx={{ mt: 2 }}>{jt('NEW JOURNEY')}</Typography><Typography variant="h1" component="h2" sx={{ mt: 1 }}>{jt('Choose how you want to start')}</Typography><Typography color="text.secondary" sx={{ mt: 1.5, maxWidth: 520 }}>{jt('Start with a blank journey or pick a proven starting point. You can customize every message, delay, audience and condition after this step.')}</Typography><Button variant="contained" startIcon={<AutoGraphRounded />} onClick={() => openBuilder()} sx={{ alignSelf: 'flex-start', mt: 3, px: 3 }}>{jt('Start from scratch')}</Button></Stack></Grid><Grid item xs={12} lg={6}><Box className="journey-create-art"><Box className="journey-art-window"><Image src={journeyTemplateHero} alt={german ? 'Vorschau des Journey-Ausgangspunkts' : 'Email journey starting point preview'} fill sizes="(max-width: 1200px) 100vw, 50vw" style={{ objectFit: 'cover' }} priority /></Box></Box></Grid></Grid></Card>
    <Card className="saas-card journey-template-panel"><Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1}><Box><Typography variant="h3">{jt('Journey starting points')}</Typography><Typography color="text.secondary" fontSize="var(--fs-12)">{jt('Pick a simple starting point for common journeys.')}</Typography></Box><Typography className="journey-easy-badge"><AutoAwesomeRounded fontSize="small" /> {jt('Easy to edit later')}</Typography></Stack><Grid container spacing={1.5} sx={{ mt: 1 }}>{templates.map(([title, description, tag, Icon, color]) => <Grid item xs={12} md={6} key={title}><Button className="journey-template-card" onClick={() => { trackNamedWebsiteEvent('journey_template_selected', { template_type: tag.toLowerCase() }); openBuilder(german ? jt(title) : title); }}><Box className="journey-template-icon" sx={{ color, bgcolor: `${color}14` }}><Icon /></Box><Box sx={{ flex: 1, textAlign: 'left' }}><Typography className="journey-template-tag">{jt(tag)}</Typography><Typography fontWeight={600} sx={{ mt: .7 }}>{jt(title)}</Typography><Typography color="text.secondary" fontSize="var(--fs-12)" sx={{ mt: .5 }}>{jt(description)}</Typography></Box><ArrowForwardRounded className="journey-template-arrow" /></Button></Grid>)}</Grid></Card>
  </Stack>;
}
