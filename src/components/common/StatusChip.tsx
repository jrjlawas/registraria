import React from 'react';
import { Chip, type ChipProps } from '@mui/material';
import { alpha } from '@mui/material/styles';

interface StatusChipProps extends Omit<ChipProps, 'color'> {
  label: string;
  hexColor?: string;
}

export const StatusChip: React.FC<StatusChipProps> = ({ label, hexColor = '#475569', size = 'small', sx, ...rest }) => (
  <Chip
    size={size}
    label={label}
    sx={{
      backgroundColor: alpha(hexColor, 0.13),
      color: hexColor,
      border: `1px solid ${alpha(hexColor, 0.28)}`,
      fontWeight: 600,
      ...sx,
    }}
    {...rest}
  />
);

export function getRequirementStatusColor(status: string): string {
  switch (status) {
    case 'Verified': return '#15803D';
    case 'Submitted': return '#0284C7';
    case 'Rejected': return '#DC2626';
    case 'Waived': return '#7C3AED';
    default: return '#D97706';
  }
}

export function getTaskStatusColor(status: string): string {
  switch (status) {
    case 'Completed': return '#15803D';
    case 'In Progress': return '#2563EB';
    case 'For Review': return '#7C3AED';
    case 'Cancelled': return '#DC2626';
    default: return '#D97706';
  }
}

export function getPriorityColor(priority: string): string {
  switch (priority) {
    case 'Urgent': return '#DC2626';
    case 'High': return '#EA580C';
    case 'Medium': return '#0284C7';
    default: return '#64748B';
  }
}

export function getAccountStatusColor(status: string): string {
  switch (status) {
    case 'Active': return '#15803D';
    case 'Pending Approval': return '#D97706';
    case 'Suspended': return '#DC2626';
    default: return '#64748B';
  }
}

export function getAvailabilityColor(status: string): string {
  switch (status) {
    case 'Available': return '#15803D';
    case 'Borrowed': return '#D97706';
    case 'In Transit': return '#0284C7';
    case 'Under Verification': return '#7C3AED';
    case 'Missing': return '#DC2626';
    default: return '#475569';
  }
}
