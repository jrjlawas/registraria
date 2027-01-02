import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  createStorageLocation,
  fetchDocumentMovements,
  fetchDocuments,
  fetchStorageLocations,
  recordDocumentMovement,
  updateStorageLocation,
} from '@/services/documents/documentService';
import {
  PHYSICAL_AVAILABILITY_STATUSES,
  STORAGE_LOCATION_TYPES,
} from '@/config/constants';
import type {
  DocumentMovement,
  MovementType,
  PhysicalAvailabilityStatus,
  RepositoryDocument,
  StorageLocation,
  StorageLocationType,
} from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import {
  getAvailabilityColor,
  StatusChip,
} from '@/components/common/StatusChip';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { formatDate, getReadableErrorMessage } from '@/utils';

const MOVEMENT_TYPES: MovementType[] = [
  'Filed',
  'Transferred',
  'Borrowed',
  'Returned',
  'Archived',
  'Marked Missing',
  'Verified',
];

export const PhysicalRecordsPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();

  const canConfigure = can('physicalRecords', 'configure');
  const canEdit = can('physicalRecords', 'edit') || can('physicalRecords', 'create');

  const [tab, setTab] = useState(0);
  const [documents, setDocuments] = useState<RepositoryDocument[]>([]);
  const [locations, setLocations] = useState<StorageLocation[]>([]);
  const [movements, setMovements] = useState<DocumentMovement[]>([]);
  const [loading, setLoading] = useState(true);

  // Location dialog
  const [locDialog, setLocDialog] = useState(false);
  const [editingLoc, setEditingLoc] = useState<StorageLocation | null>(null);
  const [locForm, setLocForm] = useState({
    locationName: '',
    locationType: 'Cabinet' as StorageLocationType,
    parentLocationId: '' as string,
    locationCode: '',
    description: '',
    isActive: true,
  });

  // Movement dialog
  const [movDialog, setMovDialog] = useState(false);
  const [movDoc, setMovDoc] = useState<RepositoryDocument | null>(null);
  const [movForm, setMovForm] = useState({
    movementType: 'Transferred' as MovementType,
    newLocationId: '',
    borrowedBy: '',
    receivedBy: '',
    releasedBy: '',
    movementDate: new Date().toISOString().slice(0, 10),
    expectedReturnDate: '',
    actualReturnDate: '',
    availabilityStatusAfter: 'Available' as PhysicalAvailabilityStatus,
    remarks: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docs, locs, movs] = await Promise.all([
        fetchDocuments(),
        fetchStorageLocations(false),
        fetchDocumentMovements(),
      ]);
      setDocuments(docs);
      setLocations(locs);
      setMovements(movs);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveLocation = async () => {
    if (!userProfile || !locForm.locationName.trim()) {
      enqueueSnackbar('Location name is required.', { variant: 'warning' });
      return;
    }
    const parent = locations.find((l) => l.id === locForm.parentLocationId);
    try {
      if (editingLoc) {
        await updateStorageLocation(
          editingLoc.id,
          {
            ...locForm,
            parentLocationId: locForm.parentLocationId || null,
            parentFullPath: parent?.fullPath,
          },
          userProfile
        );
        enqueueSnackbar('Storage location updated.', { variant: 'success' });
      } else {
        await createStorageLocation(
          {
            ...locForm,
            parentLocationId: locForm.parentLocationId || null,
            parentFullPath: parent?.fullPath,
          },
          userProfile
        );
        enqueueSnackbar('Storage location created.', { variant: 'success' });
      }
      setLocDialog(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  const openMovementDialog = (docItem: RepositoryDocument) => {
    setMovDoc(docItem);
    setMovForm({
      movementType: 'Transferred',
      newLocationId: docItem.physicalLocationId ?? '',
      borrowedBy: '',
      receivedBy: '',
      releasedBy: userProfile?.displayName ?? '',
      movementDate: new Date().toISOString().slice(0, 10),
      expectedReturnDate: '',
      actualReturnDate: '',
      availabilityStatusAfter: docItem.availabilityStatus,
      remarks: '',
    });
    setMovDialog(true);
  };

  const handleRecordMovement = async () => {
    if (!movDoc || !userProfile) return;
    const loc = locations.find((l) => l.id === movForm.newLocationId);
    try {
      await recordDocumentMovement(
        movDoc,
        {
          movementType: movForm.movementType,
          newLocationId: movForm.newLocationId || null,
          newLocationPath: loc?.fullPath ?? movDoc.physicalLocationPath ?? 'Unassigned',
          borrowedBy: movForm.borrowedBy,
          receivedBy: movForm.receivedBy,
          releasedBy: movForm.releasedBy,
          movementDate: movForm.movementDate,
          expectedReturnDate: movForm.expectedReturnDate,
          actualReturnDate: movForm.actualReturnDate,
          availabilityStatusAfter: movForm.availabilityStatusAfter,
          remarks: movForm.remarks,
        },
        userProfile
      );
      enqueueSnackbar('Document movement recorded.', { variant: 'success' });
      setMovDialog(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Physical Records Locator"
        subtitle="Manage hierarchical physical filing locations, document availability, and chain-of-custody movements."
        actions={
          canConfigure && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                setEditingLoc(null);
                setLocForm({
                  locationName: '',
                  locationType: 'Cabinet',
                  parentLocationId: '',
                  locationCode: '',
                  description: '',
                  isActive: true,
                });
                setLocDialog(true);
              }}
            >
              Add Storage Location
            </Button>
          )
        }
      />

      <Card sx={{ mb: 2.5 }}>
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 2 }}>
          <Tab label={`Physical Availability (${documents.length})`} />
          <Tab label={`Storage Hierarchy (${locations.length})`} />
          <Tab label={`Movement History (${movements.length})`} />
        </Tabs>
      </Card>

      {tab === 0 && (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Doc Ref #</TableCell>
                  <TableCell>Document Name</TableCell>
                  <TableCell>Student</TableCell>
                  <TableCell>Current Filing Path</TableCell>
                  <TableCell>Availability</TableCell>
                  <TableCell>Custodian</TableCell>
                  {canEdit && <TableCell align="right">Movement</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                      Loading records...
                    </TableCell>
                  </TableRow>
                ) : documents.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                      No documents registered yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  documents.map((d) => (
                    <TableRow key={d.id} hover>
                      <TableCell sx={{ fontWeight: 700 }}>
                        {d.documentReferenceNumber}
                      </TableCell>
                      <TableCell>{d.documentName}</TableCell>
                      <TableCell>
                        {d.studentId} — {d.studentName}
                      </TableCell>
                      <TableCell>
                        {d.physicalLocationPath || 'Unassigned'}
                        {d.physicalReferenceNumber
                          ? ` (${d.physicalReferenceNumber})`
                          : ''}
                      </TableCell>
                      <TableCell>
                        <StatusChip
                          label={d.availabilityStatus}
                          hexColor={getAvailabilityColor(d.availabilityStatus)}
                        />
                      </TableCell>
                      <TableCell>{d.currentCustodian || 'Registrar Vault'}</TableCell>
                      {canEdit && (
                        <TableCell align="right">
                          <Button
                            size="small"
                            startIcon={<SwapHorizOutlinedIcon />}
                            onClick={() => openMovementDialog(d)}
                          >
                            Log Movement
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {tab === 1 && (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Code</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Full Hierarchical Path</TableCell>
                  <TableCell>Status</TableCell>
                  {canConfigure && <TableCell align="right">Actions</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {locations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 4 }}>
                      No storage locations configured. Add Buildings, Floors, Rooms,
                      Cabinets, Shelves, or Boxes.
                    </TableCell>
                  </TableRow>
                ) : (
                  locations.map((l) => (
                    <TableRow key={l.id} hover>
                      <TableCell sx={{ fontWeight: 600 }}>{l.locationCode || '—'}</TableCell>
                      <TableCell>{l.locationType}</TableCell>
                      <TableCell>{l.fullPath}</TableCell>
                      <TableCell>
                        <StatusChip
                          label={l.isActive ? 'Active' : 'Inactive'}
                          hexColor={l.isActive ? '#15803D' : '#64748B'}
                        />
                      </TableCell>
                      {canConfigure && (
                        <TableCell align="right">
                          <Tooltip title="Edit">
                            <IconButton
                              size="small"
                              onClick={() => {
                                setEditingLoc(l);
                                setLocForm({
                                  locationName: l.locationName,
                                  locationType: l.locationType,
                                  parentLocationId: l.parentLocationId ?? '',
                                  locationCode: l.locationCode,
                                  description: l.description,
                                  isActive: l.isActive,
                                });
                                setLocDialog(true);
                              }}
                            >
                              <EditOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {tab === 2 && (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  <TableCell>Document</TableCell>
                  <TableCell>Movement</TableCell>
                  <TableCell>From</TableCell>
                  <TableCell>To</TableCell>
                  <TableCell>Custodian / Borrower</TableCell>
                  <TableCell>Status After</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {movements.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                      No document movements recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  movements.map((m) => (
                    <TableRow key={m.id} hover>
                      <TableCell>{formatDate(m.movementDate)}</TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {m.documentReferenceNumber}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {m.documentName}
                        </Typography>
                      </TableCell>
                      <TableCell>{m.movementType}</TableCell>
                      <TableCell>{m.previousLocationPath}</TableCell>
                      <TableCell>{m.newLocationPath}</TableCell>
                      <TableCell>{m.borrowedBy || m.receivedBy || '—'}</TableCell>
                      <TableCell>
                        <StatusChip
                          label={m.availabilityStatusAfter}
                          hexColor={getAvailabilityColor(m.availabilityStatusAfter)}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {/* Storage Location Dialog */}
      <Dialog open={locDialog} onClose={() => setLocDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editingLoc ? 'Edit Storage Location' : 'Add Storage Location'}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Location Type</InputLabel>
                <Select
                  label="Location Type"
                  value={locForm.locationType}
                  onChange={(e) =>
                    setLocForm({
                      ...locForm,
                      locationType: e.target.value as StorageLocationType,
                    })
                  }
                >
                  {STORAGE_LOCATION_TYPES.map((t) => (
                    <MenuItem key={t} value={t}>
                      {t}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Location Code"
                placeholder="CAB-A1"
                value={locForm.locationCode}
                onChange={(e) =>
                  setLocForm({ ...locForm, locationCode: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                required
                fullWidth
                label="Location Name"
                value={locForm.locationName}
                onChange={(e) =>
                  setLocForm({ ...locForm, locationName: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Parent Location (Optional)</InputLabel>
                <Select
                  label="Parent Location (Optional)"
                  value={locForm.parentLocationId}
                  onChange={(e) =>
                    setLocForm({ ...locForm, parentLocationId: e.target.value })
                  }
                >
                  <MenuItem value="">Top Level (No Parent)</MenuItem>
                  {locations
                    .filter((l) => !editingLoc || l.id !== editingLoc.id)
                    .map((l) => (
                      <MenuItem key={l.id} value={l.id}>
                        {l.fullPath}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Description"
                value={locForm.description}
                onChange={(e) =>
                  setLocForm({ ...locForm, description: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={locForm.isActive}
                    onChange={(e) =>
                      setLocForm({ ...locForm, isActive: e.target.checked })
                    }
                  />
                }
                label="Active"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLocDialog(false)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSaveLocation}>
            Save Location
          </Button>
        </DialogActions>
      </Dialog>

      {/* Document Movement Dialog */}
      <Dialog open={movDialog} onClose={() => setMovDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          Record Movement — {movDoc?.documentReferenceNumber}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.25 }}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Movement Type</InputLabel>
                <Select
                  label="Movement Type"
                  value={movForm.movementType}
                  onChange={(e) => {
                    const mType = e.target.value as MovementType;
                    const nextStatus: PhysicalAvailabilityStatus =
                      mType === 'Borrowed'
                        ? 'Borrowed'
                        : mType === 'Returned' || mType === 'Filed'
                          ? 'Available'
                          : mType === 'Archived'
                            ? 'Archived'
                            : mType === 'Marked Missing'
                              ? 'Missing'
                              : movForm.availabilityStatusAfter;
                    setMovForm({
                      ...movForm,
                      movementType: mType,
                      availabilityStatusAfter: nextStatus,
                    });
                  }}
                >
                  {MOVEMENT_TYPES.map((t) => (
                    <MenuItem key={t} value={t}>
                      {t}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Availability Status After</InputLabel>
                <Select
                  label="Availability Status After"
                  value={movForm.availabilityStatusAfter}
                  onChange={(e) =>
                    setMovForm({
                      ...movForm,
                      availabilityStatusAfter: e.target
                        .value as PhysicalAvailabilityStatus,
                    })
                  }
                >
                  {PHYSICAL_AVAILABILITY_STATUSES.map((s) => (
                    <MenuItem key={s} value={s}>
                      {s}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Destination Storage Location</InputLabel>
                <Select
                  label="Destination Storage Location"
                  value={movForm.newLocationId}
                  onChange={(e) =>
                    setMovForm({ ...movForm, newLocationId: e.target.value })
                  }
                >
                  <MenuItem value="">Keep Current Location</MenuItem>
                  {locations
                    .filter((l) => l.isActive)
                    .map((l) => (
                      <MenuItem key={l.id} value={l.id}>
                        {l.fullPath}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                label="Borrowed By"
                value={movForm.borrowedBy}
                onChange={(e) =>
                  setMovForm({ ...movForm, borrowedBy: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                label="Received By"
                value={movForm.receivedBy}
                onChange={(e) =>
                  setMovForm({ ...movForm, receivedBy: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                label="Released By"
                value={movForm.releasedBy}
                onChange={(e) =>
                  setMovForm({ ...movForm, releasedBy: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                type="date"
                label="Movement Date"
                InputLabelProps={{ shrink: true }}
                value={movForm.movementDate}
                onChange={(e) =>
                  setMovForm({ ...movForm, movementDate: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                type="date"
                label="Expected Return"
                InputLabelProps={{ shrink: true }}
                value={movForm.expectedReturnDate}
                onChange={(e) =>
                  setMovForm({ ...movForm, expectedReturnDate: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                type="date"
                label="Actual Return"
                InputLabelProps={{ shrink: true }}
                value={movForm.actualReturnDate}
                onChange={(e) =>
                  setMovForm({ ...movForm, actualReturnDate: e.target.value })
                }
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Remarks"
                value={movForm.remarks}
                onChange={(e) => setMovForm({ ...movForm, remarks: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMovDialog(false)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={handleRecordMovement}>
            Record Movement
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
