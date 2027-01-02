import React from 'react';
import { Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

interface LoadMoreBarProps {
  loadedCount: number;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
}

export const LoadMoreBar: React.FC<LoadMoreBarProps> = ({
  loadedCount,
  hasMore,
  loadingMore,
  onLoadMore,
}) => {
  if (!hasMore && loadedCount === 0) return null;

  return (
    <Box
      sx={{
        px: 2,
        py: 1,
        borderTop: '1px solid',
        borderColor: 'divider',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 1,
      }}
    >
      <Typography variant="caption" color="text.secondary">
        {loadedCount} record(s) loaded{hasMore ? ' (more available)' : ''}
      </Typography>
      {hasMore && (
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            variant="outlined"
            onClick={onLoadMore}
            disabled={loadingMore}
            startIcon={
              loadingMore ? <CircularProgress size={14} /> : <ExpandMoreIcon />
            }
          >
            {loadingMore ? 'Loading more...' : 'Load More Records'}
          </Button>
        </Stack>
      )}
    </Box>
  );
};
