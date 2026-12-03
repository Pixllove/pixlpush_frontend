'use client';

import { Box, Button, Container, Stack, Typography } from '@mui/material';
import ArrowOutwardRounded from '@mui/icons-material/ArrowOutwardRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import NotificationsActiveRounded from '@mui/icons-material/NotificationsActiveRounded';
import EmailRounded from '@mui/icons-material/EmailRounded';
import InsightsRounded from '@mui/icons-material/InsightsRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import ShoppingBagRounded from '@mui/icons-material/ShoppingBagRounded';
import type { ReactNode } from 'react';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export type IndustryKey = 'gaming' | 'media' | 'ecommerce' | 'mobile' | 'financial';

const industryContent = {
  gaming: {
    name: 'Gaming', tag: 'FOR GAME DEVELOPERS & PUBLISHERS',
    title: <>Turn player signals into <em>the next great session.</em></>,
    intro: 'Welcome new players, build habits around the moments they enjoy and bring lapsed players back with timely, behavior-based messaging.',
    image: '/assets/retention-journey-cartoon.webp', imageAlt: 'A connected player journey with lifecycle touchpoints',
    imageLabel: 'PLAYER JOURNEY', imageTitle: 'From first launch to next session', metric: '01', metricLabel: 'PLAYER ONBOARDING',
    proof: ['Player lifecycle journeys', 'Event-based audience groups', 'Push and email in one flow'],
    sections: [
      ['Help players reach their first win.', 'Guide new players through tutorials, account setup and the first moments that make a game click.', 'Onboarding'],
      ['Bring the right players back.', 'Use activity and lifecycle signals to reconnect with players after a quiet spell or an unfinished session.', 'Re-engagement'],
      ['Make live moments count.', 'Coordinate event announcements, new content and relevant offers for the players most likely to care.', 'Live operations'],
    ],
  },
  media: {
    name: 'News & Media', tag: 'FOR PUBLISHERS & MEDIA BRANDS',
    title: <>Make every update worth <em>coming back for.</em></>,
    intro: 'Build direct relationships with readers and viewers through timely alerts, relevant editorial updates and journeys shaped by their interests.',
    image: '/assets/case-ai1-media.webp', imageAlt: 'Media team creating content for its audience',
    imageLabel: 'READER ENGAGEMENT', imageTitle: 'The stories your audience cares about', metric: 'LIVE', metricLabel: 'CONTENT MOMENTS',
    proof: ['Breaking news and new releases', 'Interest-based audiences', 'Email and web push journeys'],
    sections: [
      ['Reach readers while the story is fresh.', 'Deliver breaking news, new episodes and important updates with timing that respects each reader.', 'Timely updates'],
      ['Turn casual visits into a habit.', 'Use reading and viewing signals to bring people back to the subjects and formats they follow.', 'Audience growth'],
      ['Support subscriptions with relevance.', 'Reconnect with readers around meaningful content and lifecycle moments, from trial to renewal.', 'Reader retention'],
    ],
  },
  ecommerce: {
    name: 'eCommerce', tag: 'FOR ECOMMERCE & RETAIL TEAMS',
    title: <>Turn shopping signals into <em>lasting customers.</em></>,
    intro: 'Connect browsing, cart and purchase behavior to helpful messages that recover intent, encourage a second order and grow customer value.',
    image: '/assets/case-auramagi.avif', imageAlt: 'Digital commerce brand and its customer experience',
    imageLabel: 'SHOPPER JOURNEY', imageTitle: 'Relevant messages, from browse to repeat order', metric: '24/7', metricLabel: 'CONNECTED JOURNEYS',
    proof: ['Browse and cart follow-ups', 'Purchase-based segments', 'Email and push campaigns'],
    sections: [
      ['Bring shoppers back to what they viewed.', 'Follow up on product interest with useful reminders and recommendations based on what people explored.', 'Browse recovery'],
      ['Recover interrupted checkouts.', 'Create a timely follow-up when a shopper leaves a cart behind, with audience rules that fit your store.', 'Cart recovery'],
      ['Give customers a reason to return.', 'Build post-purchase and replenishment journeys that help turn a first order into an ongoing relationship.', 'Repeat purchase'],
    ],
  },
  mobile: {
    name: 'Mobile Apps', tag: 'FOR MOBILE APP TEAMS',
    title: <>Make every app session <em>lead somewhere.</em></>,
    intro: 'Turn app activity into connected mobile push and email journeys that help people get started, discover more and keep using your product.',
    image: '/assets/case-pixllove.webp', imageAlt: 'A mobile-first digital product experience',
    imageLabel: 'APP LIFECYCLE', imageTitle: 'A connected path through your product', metric: 'APP', metricLabel: 'BEHAVIOR-BASED',
    proof: ['Mobile push notifications', 'In-app behavior signals', 'Cross-channel journeys'],
    sections: [
      ['Help new users find their first value.', 'Welcome people with a clear next step based on their onboarding progress and early product activity.', 'Activation'],
      ['Make useful features easier to discover.', 'Introduce relevant product capabilities when user behavior suggests they could help.', 'Engagement'],
      ['Reconnect before interest fades.', 'Create thoughtful journeys for users who have slowed down, with messages matched to their experience.', 'Retention'],
    ],
  },
  financial: {
    name: 'Financial Services', tag: 'FOR FINTECH & FINANCIAL PRODUCTS',
    title: <>Make every <em>financial interaction</em> feel effortless.</>,
    intro: 'Support the customer lifecycle with clear onboarding, relevant product education and timely service messages across push and email.',
    image: '/assets/product-analytics-dashboard.webp', imageAlt: 'A financial product analytics dashboard',
    imageLabel: 'CUSTOMER LIFECYCLE', imageTitle: 'Clear communication at every stage', metric: '360°', metricLabel: 'CUSTOMER CONTEXT',
    proof: ['Onboarding and verification journeys', 'Behavior-based audiences', 'Timely service communication'],
    sections: [
      ['Make getting started feel straightforward.', 'Guide customers through account setup and verification with helpful steps and clear status updates.', 'Onboarding'],
      ['Make product education more relevant.', 'Share useful features and guidance based on customer stage and the actions they have taken.', 'Product adoption'],
      ['Keep important communication in context.', 'Coordinate service updates and lifecycle messages through the channels your customers use.', 'Customer communication'],
    ],
  },
} satisfies Record<IndustryKey, {
  name: string; tag: string; title: ReactNode; intro: string; image: string; imageAlt: string;
  imageLabel: string; imageTitle: string; metric: string; metricLabel: string; proof: string[];
  sections: [string, string, string][];
}>;

export function getIndustry(key: string) {
  return industryContent[key as IndustryKey];
}

export default function IndustryLandingPage({ industry }: { industry: IndustryKey }) {
  const { t } = useTranslation();
  const content = industryContent[industry];
  const hasIndustryTranslations = industry === 'gaming' || industry === 'media' || industry === 'ecommerce' || industry === 'mobile' || industry === 'financial';
  const text = (key: string, fallback: string) => hasIndustryTranslations ? t(`site.industries.${industry}.${key}`) : fallback;
  const localizedContent = hasIndustryTranslations ? {
    ...content,
    name: text('name', content.name),
    tag: text('tag', content.tag),
    title: <>{text('titlePrefix', industry === 'gaming' ? 'Turn player signals into' : industry === 'media' ? 'Make every update worth' : industry === 'ecommerce' ? 'Turn shopping signals into' : industry === 'mobile' ? 'Make every app session' : 'Make every')} <em>{text('titleAccent', industry === 'gaming' ? 'the next great session.' : industry === 'media' ? 'coming back for.' : industry === 'ecommerce' ? 'lasting customers.' : industry === 'mobile' ? 'lead somewhere.' : 'financial interaction')}</em>{industry === 'financial' ? ` ${text('titleSuffix', 'feel effortless.')}` : ''}</>,
    intro: text('intro', content.intro),
    imageAlt: text('imageAlt', content.imageAlt),
    imageLabel: text('imageLabel', content.imageLabel),
    imageTitle: text('imageTitle', content.imageTitle),
    metric: text('metric', content.metric),
    metricLabel: text('metricLabel', content.metricLabel),
    proof: content.proof.map((item, index) => text(`proof.${index}`, item)),
    sections: content.sections.map(([title, body, label], index) => [
      text(`sections.${index}.title`, title),
      text(`sections.${index}.body`, body),
      text(`sections.${index}.label`, label),
    ] as [string, string, string]),
  } : content;
  const SectionIcons = [AutoAwesomeRounded, NotificationsActiveRounded, InsightsRounded];

  return <>
    <Box component="header" className="industry-hero">
      <Container maxWidth="lg" className="industry-hero-inner">
        <Box className="industry-hero-copy">
          <Typography className="industry-eyebrow"><span />{localizedContent.tag}</Typography>
          <Typography variant="h1" className="industry-title">{localizedContent.title}</Typography>
          <Typography className="industry-intro">{localizedContent.intro}</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.25} className="industry-actions">
            <Button href="/get-started" variant="contained" endIcon={<ArrowOutwardRounded />}>{text('actions.startFree', 'Start for free')}</Button>
            <Button href="/pricing" className="industry-secondary">{text('actions.explorePlatform', 'Explore the platform')} <ArrowOutwardRounded /></Button>
          </Stack>
          <Box className="industry-proof">{localizedContent.proof.map((item) => <span key={item}><CheckCircleRounded />{item}</span>)}</Box>
        </Box>
        <Box className={`industry-visual ${industry === 'gaming' ? 'industry-visual-game' : ''} ${industry === 'media' ? 'industry-visual-news' : ''} ${industry === 'ecommerce' ? 'industry-visual-shop' : ''} ${industry === 'financial' ? 'industry-visual-finance' : ''}`} aria-label={localizedContent.imageTitle}>
          {industry === 'gaming' ? <>
            <Box className="game-sky"><span className="game-moon" /><i className="game-star game-star-one" /><i className="game-star game-star-two" /><i className="game-star game-star-three" /><i className="game-star game-star-four" /></Box>
            <Box className="game-mountain game-mountain-back" /><Box className="game-mountain game-mountain-front" />
            <Box className="game-platform game-platform-one" /><Box className="game-platform game-platform-two" /><Box className="game-ground" />
            <Box className="game-coin game-coin-one">✦</Box><Box className="game-coin game-coin-two">✦</Box><Box className="game-coin game-coin-three">✦</Box>
            <Box className="game-player"><i /><b /><span /><em /></Box>
            <Box className="game-event"><span>{text('visual.liveEvent', 'LIVE EVENT')}</span><b>NEON RUN</b><small>{text('visual.eventSubtitle', 'New challenge unlocked')}</small><i><span /></i></Box>
            <Box className="game-level"><span>{text('visual.level', 'LVL')}</span><b>12</b><i><span /></i></Box>
            <Box className="game-push"><NotificationsActiveRounded /><span><b>{text('visual.squadTitle', 'Your squad is back online')}</b><small>{text('visual.squadSubtitle', '2 friends started a new run')}</small></span></Box>
            <Box className="industry-visual-caption"><span /> {text('visual.caption', 'A game world that keeps moving')}</Box>
          </> : industry === 'ecommerce' ? <>
            <Box className="shop-announcement">{text('visual.announcement', 'A LITTLE GLOW GOES A LONG WAY')} <i /> {text('visual.shipping', 'FREE SHIPPING OVER $50')}</Box>
            <Box className="shop-masthead"><Box className="shop-brand"><i />SOL & SKIN</Box><Box className="shop-search"><span>⌕</span>{text('visual.search', 'Search skincare...')}</Box><Box className="shop-menu"><span>{text('visual.bestsellers', 'BESTSELLERS')}</span><span>{text('visual.skincare', 'SKINCARE')}</span><span>{text('visual.ourStory', 'OUR STORY')}</span></Box><Box className="shop-bag">{text('visual.bag', 'BAG')} <b>2</b></Box></Box>
            <Box className="shop-hero-copy"><span>{text('visual.dailyRitual', 'YOUR DAILY RITUAL')} <i /></span><b>{text('visual.heroTitle', 'Skincare that')}<br />{text('visual.heroTitleLine', 'feels like you.')}</b><small>{text('visual.heroDescription', 'Thoughtful essentials for a softer, brighter everyday glow.')}</small><Box className="shop-cta">{text('visual.shopBestsellers', 'SHOP BESTSELLERS')} <b>↗</b></Box></Box>
            <Box className="shop-products">
              <Box className="shop-product shop-product-vase"><Box className="shop-serum"><i /></Box><b>{text('visual.serum', 'Daily Glow Serum')}</b><small>$38 <del>$46</del></small><i className="shop-product-favorite">♡</i><span className="shop-product-tag">{text('visual.bestseller', 'BESTSELLER')}</span></Box>
              <Box className="shop-product shop-product-bag"><Box className="shop-cream"><i /></Box><b>{text('visual.cream', 'Cloud Cream')}</b><small>$32 <del>$39</del></small><i className="shop-product-favorite">♡</i></Box>
              <Box className="shop-product shop-product-candle"><Box className="shop-cleanser"><i /></Box><b>{text('visual.cleanser', 'Soft Reset Cleanser')}</b><small>$26 <del>$31</del></small><i className="shop-product-favorite">♡</i></Box>
            </Box>
            <Box className="shop-cart-note"><Box className="shop-cart-icon"><ShoppingBagRounded /></Box><span><small>{text('visual.routineWaiting', 'YOUR ROUTINE IS WAITING')}</small><b>{text('visual.keepGlow', 'Keep your glow going')}</b><i>{text('visual.cartItems', 'Daily Glow Serum · Cloud Cream')}</i></span><Box className="shop-cart-arrow">↗</Box></Box>
            <Box className="industry-visual-caption"><span /> {text('visual.caption', 'A thoughtful nudge, right when it helps')}</Box>
          </> : industry === 'financial' ? <>
            <Box className="finance-app">
              <Box className="finance-topbar"><Box className="finance-bank-brand"><i /> MONO BANK</Box><Box className="finance-user">JD</Box></Box>
              <Box className="finance-greeting"><small>{text('visual.greeting', 'GOOD MORNING, JAMIE')}</small><b>{text('visual.moneyHeadline', 'Your money,')}<br />{text('visual.moneySubline', 'in a good place.')}</b></Box>
              <Box className="finance-account"><span>{text('visual.totalBalance', 'TOTAL BALANCE')} <i>•••</i></span><b>$12,840<small>.50</small></b><Box className="finance-chart"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></Box><small>↑ 8.4% <em>{text('visual.thisMonth', 'this month')}</em></small></Box>
              <Box className="finance-actions"><span><i>↗</i>{text('visual.send', 'Send')}</span><span><i>＋</i>{text('visual.add', 'Add')}</span><span><i>⇄</i>{text('visual.transfer', 'Transfer')}</span><span><i>•••</i>{text('visual.more', 'More')}</span></Box>
              <Box className="finance-transactions"><b>{text('visual.recentActivity', 'Recent activity')} <small>{text('visual.seeAll', 'See all')}</small></b><span><i className="finance-merchant finance-merchant-one">N</i><span><b>Northstar Market</b><small>{text('visual.groceries', 'Today · Groceries')}</small></span><em>−$48.20</em></span><span><i className="finance-merchant finance-merchant-two">☕</i><span><b>Sunday Coffee</b><small>{text('visual.dining', 'Today · Dining')}</small></span><em>−$6.80</em></span></Box>
            </Box>
            <Box className="finance-alert"><Box><NotificationsActiveRounded /></Box><span><small>{text('visual.smartMoneyTip', 'SMART MONEY TIP')}</small><b>{text('visual.savingsGoal', 'Your savings goal is almost there')}</b><i>{text('visual.savingsDistance', 'You’re just $120 away this month')}</i></span><em>↗</em></Box>
            <Box className="industry-visual-caption"><span /> {text('visual.caption', 'Helpful banking, at the right moment')}</Box>
          </> : industry === 'media' ? <>
            <Box className="news-masthead"><Box className="news-brand"><i />THE DAILY SIGNAL</Box><Box className="news-nav"><span>{text('visual.world', 'WORLD')}</span><span>{text('visual.business', 'BUSINESS')}</span><span>{text('visual.culture', 'CULTURE')}</span><b>● {text('visual.live', 'LIVE')}</b></Box></Box>
            <Box className="news-feature">
              <Box className="news-feature-image"><span className="news-city-sun" /><i className="news-city-block news-city-one" /><i className="news-city-block news-city-two" /><i className="news-city-block news-city-three" /><i className="news-city-block news-city-four" /><i className="news-city-block news-city-five" /><i className="news-city-block news-city-six" /><Box className="news-breaking">{text('visual.breaking', 'BREAKING')}</Box></Box>
              <Box className="news-feature-copy"><span>{text('visual.topStory', 'TOP STORY')} <i /> {text('visual.readTime', '4 MIN READ')}</span><b>{text('visual.featureTitle', 'What readers need to know today')}</b><small>{text('visual.featureDescription', 'Clear, timely updates from the stories shaping the moment.')}</small></Box>
            </Box>
            <Box className="news-headlines"><span><i>01</i><b>{text('visual.morningBriefing', 'Morning briefing')}</b><small>{text('visual.morningDescription', 'What matters today')}</small></span><span><i>02</i><b>{text('visual.marketUpdate', 'Market update')}</b><small>{text('visual.marketDescription', 'Latest developments')}</small></span><span><i>03</i><b>{text('visual.cultureIdeas', 'Culture & ideas')}</b><small>{text('visual.cultureDescription', 'Stories to explore')}</small></span></Box>
            <Box className="news-push"><NotificationsActiveRounded /><span><b>{text('visual.alertTitle', 'Breaking: your news alert')}</b><small>{text('visual.alertDescription', 'A story you follow is developing now.')}</small></span><i /></Box>
            <Box className="industry-visual-caption"><span /> {text('visual.caption', 'Timely stories for the right audience')}</Box>
          </> : <>
            <Box component="img" src={content.image} alt={localizedContent.imageAlt} className="industry-image" />
            <Box className="industry-image-shade" />
            <Box className="industry-visual-label"><span className="industry-live-dot" />{localizedContent.imageLabel}</Box>
            <Box className="industry-visual-title">{localizedContent.imageTitle}</Box>
            <Box className="industry-notification industry-notification-one"><NotificationsActiveRounded /><span><b>{localizedContent.metric}</b><small>{localizedContent.metricLabel}</small></span><i /></Box>
            <Box className="industry-notification industry-notification-two"><EmailRounded /><span><b>{text('visual.journeyReady', 'Journey ready')}</b><small>{text('visual.pushEmailConnected', 'Push + email, connected')}</small></span><i /></Box>
            <Box className="industry-visual-caption"><span /> {text('visual.caption', 'Built around real customer behavior')}</Box>
          </>}
        </Box>
      </Container>
      <Box className="industry-ribbon"><span>{text('ribbon.signal', 'UNDERSTAND THE SIGNAL')}</span><i /><span>{text('ribbon.audience', 'REACH THE RIGHT AUDIENCE')}</span><i /><span>{text('ribbon.learning', 'KEEP LEARNING')}</span></Box>
    </Box>

    <Box component="section" className="industry-section" aria-labelledby="industry-section-heading">
      <Container maxWidth="lg">
        <Box className="industry-section-heading">
          <Typography className="industry-section-eyebrow">{text('section.eyebrow', `BUILT FOR ${localizedContent.name.toUpperCase()}`)}</Typography>
          <Typography id="industry-section-heading" variant="h2">{text('section.title', 'The moments that move your industry.')}</Typography>
          <Typography>{text('section.body', 'Bring audience context and customer communication together in one connected lifecycle.')}</Typography>
        </Box>
        <Box className="industry-feature-list">
          {localizedContent.sections.map(([title, body, label], index) => {
            const Icon = SectionIcons[index];
            return <Box component="article" className={`industry-feature-row ${index % 2 ? 'industry-feature-reverse' : ''}`} key={title}>
              <Box className="industry-feature-art">
                <Box className="industry-art-window">
                  <Box className="industry-art-window-head"><span /><span /><span /><b>{localizedContent.name.toUpperCase()} · {label.toUpperCase()}</b></Box>
                  <Box className="industry-art-message"><Box className="industry-art-icon"><Icon /></Box><span><b>{title}</b><small>{text('article.audienceStep', `${localizedContent.name} audience · journey step ${index + 1}`).replace('{{step}}', String(index + 1))}</small></span><i /></Box>
                  <Box className="industry-art-flow"><span className="industry-art-node"><InsightsRounded /></span><i /><span className="industry-art-node"><NotificationsActiveRounded /></span><i /><span className="industry-art-node"><EmailRounded /></span></Box>
                  <Box className="industry-art-footer"><span><b>{text('article.audience', 'Audience')}</b><small>{text('article.behaviorGroup', 'Behavior-based group')}</small></span><span><b>{text('article.channels', 'Channels')}</b><small>{text('article.pushEmail', 'Push + email')}</small></span></Box>
                </Box>
                <Box className="industry-art-glow" />
              </Box>
              <Box className="industry-feature-copy">
                <Typography className="industry-card-label">0{index + 1} · {label}</Typography>
                <Typography component="h3">{title}</Typography>
                <Typography className="industry-card-body">{body}</Typography>
                <Box className="industry-card-link">{text('article.exploreJourney', 'Explore the journey')} <ArrowOutwardRounded /></Box>
              </Box>
            </Box>;
          })}
        </Box>
      </Container>
    </Box>

    <Box component="section" className="industry-platform">
      <Container maxWidth="lg" className="industry-platform-inner">
        <Box className="industry-platform-copy">
          <Typography className="industry-section-eyebrow">{text('platform.eyebrow', 'ONE CONNECTED WORKSPACE')}</Typography>
          <Typography variant="h2">{text('platform.title', 'From audience insight to messages that matter.')}</Typography>
          <Typography>{text('platform.body', 'Use product signals and audience groups to coordinate email, push notifications and automated journeys—with performance insights to guide what comes next.')}</Typography>
          <Button href="/product" endIcon={<ArrowOutwardRounded />}>{text('platform.cta', 'See the PixlPush platform')}</Button>
        </Box>
        <Box className="industry-platform-panel">
          <Box className="industry-panel-top"><span /><span /><span /><b>PIXLPUSH · JOURNEY OVERVIEW</b></Box>
          <Box className="industry-panel-user"><Box className="industry-panel-avatar"><InsightsRounded /></Box><span><b>{text('panel.audienceInsight', 'Audience insight')}</b><small>{text('panel.behaviorSignals', 'Behavior and lifecycle signals connected')}</small></span><i>{text('panel.ready', 'READY')}</i></Box>
          <Box className="industry-panel-stats"><Box><small>{text('panel.channels', 'CHANNELS')}</small><b>{text('panel.pushEmail', 'Push + email')}</b><span><NotificationsActiveRounded /> <EmailRounded /></span></Box><Box><small>{text('panel.journeyStatus', 'JOURNEY STATUS')}</small><b>{text('panel.active', 'Active')}</b><span className="industry-status">● {text('panel.learning', 'Learning')}</span></Box></Box>
          <Box className="industry-panel-opportunity"><AutoAwesomeRounded /><span><b>{text('panel.nextStep', 'A more relevant next step')}</b><small>{text('panel.nextStepBody', 'Build a journey around the audience goal.')}</small></span><ArrowOutwardRounded /></Box>
        </Box>
      </Container>
    </Box>
  </>;
}
