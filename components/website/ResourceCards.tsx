'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, Grid, Skeleton, Typography } from '@mui/material';
import { useTranslation } from '@/components/i18n/LanguageProvider';

export function ResourceCards() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  useEffect(() => { const timer = setTimeout(() => setLoading(false), 500); return () => clearTimeout(timer); }, []);
  return <Grid container spacing={2}>{loading ? [1,2,3].map((item) => <Grid item xs={12} md={4} key={item}><Card sx={{ height: 245 }}><CardContent sx={{ p: 3.5 }}><Skeleton width="30%" /><Skeleton width="90%" height={45} sx={{ mt: 2 }} /><Skeleton /><Skeleton width="80%" /><Skeleton width="35%" sx={{ mt: 4 }} /></CardContent></Card></Grid>) : [0,1,2].map((index) => <Grid item xs={12} md={4} key={index}><Card sx={{ height:'100%', border:'1px solid #eee7f1' }}><CardContent sx={{ p:3.5 }}><Typography color="secondary" fontWeight={500} fontSize="var(--fs-12)" letterSpacing=".12em">{t(`site.resources.cards.${index}.tag`)}</Typography><Typography variant="h5" component="h3" sx={{ mt:3, fontWeight:600 }}>{t(`site.resources.cards.${index}.title`)}</Typography><Typography color="text.secondary" sx={{ mt:1.5, lineHeight:1.6 }}>{t(`site.resources.cards.${index}.description`)}</Typography><Typography color="primary" fontWeight={600} sx={{ mt:4 }}>{t('site.resources.readResource')}</Typography></CardContent></Card></Grid>)}</Grid>;
}
