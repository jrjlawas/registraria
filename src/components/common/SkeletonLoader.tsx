import React from 'react';
import { Box, Card, CardContent, Grid, Skeleton, Stack } from '@mui/material';

export type SkeletonVariant = 'form' | 'table' | 'dashboard' | 'detail';

interface SkeletonLoaderProps {
  variant?: SkeletonVariant;
  rows?: number;
}

export const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({
  variant = 'form',
  rows = 6,
}) => {
  if (variant === 'dashboard') {
    return (
      <Box>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          spacing={2}
          sx={{ mb: 3 }}
        >
          <Box>
            <Skeleton variant="text" width={220} height={34} />
            <Skeleton variant="text" width={320} height={20} />
          </Box>
          <Skeleton variant="rounded" width={190} height={38} />
        </Stack>

        <Card sx={{ p: 2, mb: 3 }}>
          <Grid container spacing={2}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Grid item xs={12} sm={4} md={2.4} key={i}>
                <Skeleton variant="rounded" height={40} />
              </Grid>
            ))}
          </Grid>
        </Card>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <Grid item xs={6} sm={4} md={2.4} key={i}>
              <Card>
                <CardContent sx={{ p: 2.25 }}>
                  <Skeleton variant="text" width="60%" height={18} />
                  <Skeleton variant="text" width="40%" height={40} sx={{ mt: 0.5 }} />
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>

        <Grid container spacing={2.5}>
          <Grid item xs={12} md={5}>
            <Card sx={{ p: 2.5, height: 320 }}>
              <Skeleton variant="text" width={180} height={26} sx={{ mb: 2 }} />
              <Skeleton variant="circular" width={180} height={180} sx={{ mx: 'auto' }} />
            </Card>
          </Grid>
          <Grid item xs={12} md={7}>
            <Card sx={{ p: 2.5, height: 320 }}>
              <Skeleton variant="text" width={200} height={26} sx={{ mb: 2 }} />
              <Skeleton variant="rounded" height={230} />
            </Card>
          </Grid>
        </Grid>
      </Box>
    );
  }

  if (variant === 'table') {
    return (
      <Box>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          spacing={2}
          sx={{ mb: 3 }}
        >
          <Box>
            <Skeleton variant="text" width={210} height={34} />
            <Skeleton variant="text" width={340} height={20} />
          </Box>
          <Stack direction="row" spacing={1}>
            <Skeleton variant="rounded" width={110} height={38} />
            <Skeleton variant="rounded" width={140} height={38} />
          </Stack>
        </Stack>
        <Card sx={{ p: 2, mb: 2.5 }}>
          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <Skeleton variant="rounded" height={40} />
            </Grid>
            <Grid item xs={12} sm={6} md={3.5}>
              <Skeleton variant="rounded" height={40} />
            </Grid>
            <Grid item xs={12} sm={6} md={3.5}>
              <Skeleton variant="rounded" height={40} />
            </Grid>
          </Grid>
        </Card>
        <Card sx={{ p: 2 }}>
          <Skeleton variant="rounded" height={42} sx={{ mb: 1.5 }} />
          <Stack spacing={1.25}>
            {Array.from({ length: rows }).map((_, idx) => (
              <Skeleton key={idx} variant="rounded" height={46} />
            ))}
          </Stack>
        </Card>
      </Box>
    );
  }

  if (variant === 'detail') {
    return (
      <Box>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          spacing={2}
          sx={{ mb: 3 }}
        >
          <Box>
            <Skeleton variant="text" width={200} height={34} />
            <Skeleton variant="text" width={300} height={20} />
          </Box>
          <Stack direction="row" spacing={1}>
            <Skeleton variant="rounded" width={90} height={38} />
            <Skeleton variant="rounded" width={130} height={38} />
          </Stack>
        </Stack>
        <Grid container spacing={3}>
          <Grid item xs={12} lg={8}>
            <Card sx={{ p: 2, mb: 2.5 }}>
              <Skeleton variant="rounded" height={36} />
            </Card>
            <Card sx={{ p: 3 }}>
              <Grid container spacing={2.5}>
                {Array.from({ length: 6 }).map((_, idx) => (
                  <Grid item xs={12} sm={6} key={idx}>
                    <Skeleton variant="text" width="40%" height={18} />
                    <Skeleton variant="text" width="80%" height={26} />
                  </Grid>
                ))}
              </Grid>
            </Card>
          </Grid>
          <Grid item xs={12} lg={4}>
            <Card sx={{ p: 3 }}>
              <Skeleton variant="rounded" height={220} />
            </Card>
          </Grid>
        </Grid>
      </Box>
    );
  }

  // 'form' default
  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Skeleton variant="text" width={240} height={34} />
          <Skeleton variant="text" width={360} height={20} />
        </Box>
        <Skeleton variant="rounded" width={130} height={38} />
      </Stack>

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <Stack spacing={3}>
            <Card sx={{ p: 3 }}>
              <Skeleton variant="text" width={190} height={28} sx={{ mb: 2 }} />
              <Skeleton variant="rounded" height={54} />
            </Card>
            <Card sx={{ p: 3 }}>
              <Skeleton variant="text" width={220} height={28} sx={{ mb: 2 }} />
              <Grid container spacing={2}>
                <Grid item xs={12} sm={8}>
                  <Skeleton variant="rounded" height={46} />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Skeleton variant="rounded" height={46} />
                </Grid>
                <Grid item xs={12}>
                  <Skeleton variant="rounded" height={46} />
                </Grid>
              </Grid>
            </Card>
          </Stack>
        </Grid>
        <Grid item xs={12} lg={4}>
          <Card sx={{ p: 3 }}>
            <Skeleton variant="text" width={200} height={28} sx={{ mb: 1.5 }} />
            <Skeleton variant="text" width="90%" height={18} sx={{ mb: 2 }} />
            <Stack spacing={1.5}>
              <Skeleton variant="rounded" height={72} />
              <Skeleton variant="rounded" height={72} />
            </Stack>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};
