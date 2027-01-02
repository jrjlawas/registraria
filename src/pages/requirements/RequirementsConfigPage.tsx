import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  ListItemText,
  MenuItem,
  OutlinedInput,
  Select,
  Stack,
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
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import ContentPasteOutlinedIcon from '@mui/icons-material/ContentPasteOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { useSnackbar } from 'notistack';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionContext';
import {
  bulkCreateRequirementTemplates,
  createRequirementTemplate,
  deleteRequirementTemplate,
  fetchDocumentTypes,
  fetchRequirementTemplates,
  templateAppliesToDocumentType,
  updateRequirementTemplate,
} from '@/services/documentTypes/documentTypeService';
import type { DocumentType, RequirementTemplate } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusChip } from '@/components/common/StatusChip';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { getReadableErrorMessage } from '@/utils';

interface BulkRow {
  key: string;
  displayOrder: number;
  requirementName: string;
  description: string;
  documentTypeIds: string[];
  isMandatory: boolean;
  isActive: boolean;
}

const createBlankBulkRow = (
  order: number,
  defaultDocTypeIds: string[] = []
): BulkRow => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  displayOrder: order,
  requirementName: '',
  description: '',
  documentTypeIds: defaultDocTypeIds,
  isMandatory: true,
  isActive: true,
});

export const RequirementsConfigPage: React.FC = () => {
  const { userProfile } = useAuth();
  const { can } = usePermissions();
  const { enqueueSnackbar } = useSnackbar();
  const canConfigure = can('requirements', 'configure');

  const [tab, setTab] = useState(0);
  const [documentTypes, setDocumentTypes] = useState<DocumentType[]>([]);
  const [templates, setTemplates] = useState<RequirementTemplate[]>([]);
  const [selectedDocTypeId, setSelectedDocTypeId] = useState('');
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RequirementTemplate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RequirementTemplate | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    documentTypeIds: [] as string[],
    requirementName: '',
    description: '',
    isMandatory: true,
    displayOrder: 1,
    isActive: true,
  });

  // Bulk Excel-like Grid State
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([
    createBlankBulkRow(1),
    createBlankBulkRow(2),
    createBlankBulkRow(3),
    createBlankBulkRow(4),
    createBlankBulkRow(5),
  ]);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [pasteDialogOpen, setPasteDialogOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [focusedCell, setFocusedCell] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [selectionRange, setSelectionRange] = useState<{
    startRow: number;
    startCol: number;
    endRow: number;
    endCol: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const cellRefs = React.useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    const handleMouseUp = () => setIsDragging(false);
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dts, tpls] = await Promise.all([
        fetchDocumentTypes(false),
        fetchRequirementTemplates(undefined, false),
      ]);
      setDocumentTypes(dts);
      setTemplates(tpls);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const docTypeMap = useMemo(() => {
    const map = new Map<string, DocumentType>();
    for (const dt of documentTypes) map.set(dt.id, dt);
    return map;
  }, [documentTypes]);

  const getTemplateDocTypeIds = (t: RequirementTemplate): string[] => {
    if (Array.isArray(t.documentTypeIds) && t.documentTypeIds.length > 0) {
      return t.documentTypeIds;
    }
    return t.documentTypeId ? [t.documentTypeId] : [];
  };

  const getTemplateDocTypeLabels = (t: RequirementTemplate): string[] => {
    const ids = getTemplateDocTypeIds(t);
    if (ids.length > 0) {
      return ids.map((id, idx) => {
        const dt = docTypeMap.get(id);
        if (dt) return dt.code || dt.documentTypeName;
        return t.documentTypeNames?.[idx] ?? t.documentTypeName ?? 'Unknown';
      });
    }
    return t.documentTypeName ? [t.documentTypeName] : [];
  };

  const filteredTemplates = useMemo(() => {
    if (!selectedDocTypeId) return templates;
    return templates.filter((t) =>
      templateAppliesToDocumentType(t, selectedDocTypeId)
    );
  }, [templates, selectedDocTypeId]);

  const openCreate = () => {
    const initialIds = selectedDocTypeId
      ? [selectedDocTypeId]
      : documentTypes[0]
        ? [documentTypes[0].id]
        : [];
    setEditing(null);
    setForm({
      documentTypeIds: initialIds,
      requirementName: '',
      description: '',
      isMandatory: true,
      displayOrder: templates.length + 1,
      isActive: true,
    });
    setDialogOpen(true);
  };

  const openEdit = (tpl: RequirementTemplate) => {
    setEditing(tpl);
    setForm({
      documentTypeIds: getTemplateDocTypeIds(tpl),
      requirementName: tpl.requirementName,
      description: tpl.description,
      isMandatory: tpl.isMandatory,
      displayOrder: tpl.displayOrder,
      isActive: tpl.isActive,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (
      !userProfile ||
      form.documentTypeIds.length === 0 ||
      !form.requirementName.trim()
    ) {
      enqueueSnackbar(
        'Select at least one Document Type and enter a Requirement Name.',
        { variant: 'warning' }
      );
      return;
    }

    const assignedNames = form.documentTypeIds
      .map((id) => docTypeMap.get(id)?.documentTypeName ?? '')
      .filter(Boolean);

    setSaving(true);
    try {
      if (editing) {
        await updateRequirementTemplate(
          editing.id,
          {
            documentTypeIds: form.documentTypeIds,
            documentTypeNames: assignedNames,
            documentTypeId: form.documentTypeIds[0] ?? '',
            documentTypeName: assignedNames[0] ?? '',
            requirementName: form.requirementName.trim(),
            description: form.description.trim(),
            isMandatory: form.isMandatory,
            displayOrder: form.displayOrder,
            isActive: form.isActive,
          },
          userProfile
        );
        enqueueSnackbar('Requirement template updated.', { variant: 'success' });
      } else {
        await createRequirementTemplate(
          {
            documentTypeIds: form.documentTypeIds,
            documentTypeNames: assignedNames,
            documentTypeId: form.documentTypeIds[0] ?? '',
            documentTypeName: assignedNames[0] ?? '',
            requirementName: form.requirementName.trim(),
            description: form.description.trim(),
            isMandatory: form.isMandatory,
            displayOrder: form.displayOrder,
            isActive: form.isActive,
          },
          userProfile
        );
        enqueueSnackbar('Reusable requirement template created.', {
          variant: 'success',
        });
      }
      setDialogOpen(false);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !userProfile) return;
    const label = getTemplateDocTypeLabels(deleteTarget).join(', ');
    try {
      await deleteRequirementTemplate(
        deleteTarget.id,
        `${deleteTarget.requirementName} (${label})`,
        userProfile
      );
      enqueueSnackbar('Requirement template deleted.', { variant: 'success' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    }
  };

  // ---------- Bulk Excel-like Grid Handlers ----------

  const updateBulkRow = (key: string, patch: Partial<BulkRow>) => {
    setBulkRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  };

  const addBulkRows = (count: number) => {
    setBulkRows((prev) => {
      const startOrder =
        prev.length > 0
          ? Math.max(...prev.map((r) => r.displayOrder)) + 1
          : templates.length + 1;
      const newRows = Array.from({ length: count }, (_, i) =>
        createBlankBulkRow(startOrder + i)
      );
      return [...prev, ...newRows];
    });
  };

  const removeBulkRow = (key: string) => {
    setBulkRows((prev) => prev.filter((r) => r.key !== key));
  };

  const assignAllDocTypesToAllRows = () => {
    const allIds = documentTypes.map((d) => d.id);
    setBulkRows((prev) => prev.map((r) => ({ ...r, documentTypeIds: allIds })));
  };

  const getCellValueAsText = (row: BulkRow, colIdx: number): string => {
    switch (colIdx) {
      case 0:
        return String(row.displayOrder);
      case 1:
        return row.requirementName;
      case 2:
        return row.description;
      case 3:
        return row.documentTypeIds
          .map((id) => docTypeMap.get(id)?.code || docTypeMap.get(id)?.documentTypeName || id)
          .join(', ');
      case 4:
        return row.isMandatory ? 'Yes' : 'No';
      case 5:
        return row.isActive ? 'Yes' : 'No';
      default:
        return '';
    }
  };

  const applyValueToCell = (row: BulkRow, colIdx: number, rawVal: string): BulkRow => {
    const val = rawVal.trim();
    switch (colIdx) {
      case 0: {
        const parsedNum = Number(val);
        return { ...row, displayOrder: Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : row.displayOrder };
      }
      case 1:
        return { ...row, requirementName: val };
      case 2:
        return { ...row, description: val };
      case 3: {
        if (!val) return { ...row, documentTypeIds: [] };
        if (val.toLowerCase() === 'all') {
          return { ...row, documentTypeIds: documentTypes.map((d) => d.id) };
        }
        const tokens = val
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        const matched = documentTypes
          .filter(
            (dt) =>
              tokens.includes(dt.code.toLowerCase()) ||
              tokens.includes(dt.documentTypeName.toLowerCase())
          )
          .map((dt) => dt.id);
        return { ...row, documentTypeIds: matched };
      }
      case 4: {
        const lower = val.toLowerCase();
        const isMand = !(
          lower === 'no' ||
          lower === 'false' ||
          lower === 'optional' ||
          lower === '0'
        );
        return { ...row, isMandatory: isMand };
      }
      case 5: {
        const lower = val.toLowerCase();
        const isAct = !(
          lower === 'no' ||
          lower === 'false' ||
          lower === 'inactive' ||
          lower === '0'
        );
        return { ...row, isActive: isAct };
      }
      default:
        return row;
    }
  };

  const handleCellPaste = (
    e: React.ClipboardEvent,
    startRowIdx: number,
    startColIdx: number
  ) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;

    const isMultiCell = text.includes('\t') || text.includes('\n');
    const isNonTextCell = startColIdx >= 3;

    // For single-value paste into text/number inputs (cols 0, 1, 2), allow normal inline editing
    if (!isMultiCell && !isNonTextCell) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const rawLines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    if (rawLines.length > 1 && rawLines[rawLines.length - 1] === '') {
      rawLines.pop();
    }
    const matrix = rawLines.map((line) => line.split('\t'));

    setBulkRows((prev) => {
      const next = [...prev];
      const maxOrder =
        next.length > 0
          ? Math.max(...next.map((r) => r.displayOrder))
          : templates.length;

      while (next.length < startRowIdx + matrix.length) {
        next.push(createBlankBulkRow(maxOrder + (next.length - prev.length) + 1));
      }

      matrix.forEach((cols, rOffset) => {
        const targetRowIdx = startRowIdx + rOffset;
        let updatedRow = { ...next[targetRowIdx] };
        cols.forEach((cellVal, cOffset) => {
          const targetColIdx = startColIdx + cOffset;
          if (targetColIdx <= 5) {
            updatedRow = applyValueToCell(updatedRow, targetColIdx, cellVal);
          }
        });
        next[targetRowIdx] = updatedRow;
      });

      return next;
    });

    enqueueSnackbar(
      `Pasted ${matrix.length} row(s) starting at Row ${startRowIdx + 1}.`,
      { variant: 'success' }
    );
  };

  const selectCell = (rowIdx: number, colIdx: number, extend = false) => {
    if (extend && focusedCell) {
      setSelectionRange({
        startRow: focusedCell.rowIdx,
        startCol: focusedCell.colIdx,
        endRow: rowIdx,
        endCol: colIdx,
      });
    } else {
      setFocusedCell({ rowIdx, colIdx });
      setSelectionRange({
        startRow: rowIdx,
        startCol: colIdx,
        endRow: rowIdx,
        endCol: colIdx,
      });
    }
  };

  const isCellActive = (rowIdx: number, colIdx: number): boolean =>
    focusedCell?.rowIdx === rowIdx && focusedCell?.colIdx === colIdx;

  const isCellInSelection = (rowIdx: number, colIdx: number): boolean => {
    if (!selectionRange) return false;
    const minR = Math.min(selectionRange.startRow, selectionRange.endRow);
    const maxR = Math.max(selectionRange.startRow, selectionRange.endRow);
    const minC = Math.min(selectionRange.startCol, selectionRange.endCol);
    const maxC = Math.max(selectionRange.startCol, selectionRange.endCol);
    return rowIdx >= minR && rowIdx <= maxR && colIdx >= minC && colIdx <= maxC;
  };

  const getCellHighlightSx = (rowIdx: number, colIdx: number) => {
    const active = isCellActive(rowIdx, colIdx);
    const selected = isCellInSelection(rowIdx, colIdx);
    return {
      outline: active
        ? '2px solid'
        : selected
          ? '1px solid'
          : 'none',
      outlineColor: active ? 'primary.main' : selected ? 'primary.light' : 'transparent',
      outlineOffset: '-2px',
      bgcolor: active
        ? 'rgba(27, 54, 93, 0.08)'
        : selected
          ? 'rgba(27, 54, 93, 0.05)'
          : 'transparent',
      transition: 'background-color 0.1s ease',
      userSelect: isDragging ? 'none' : 'auto',
    };
  };

  const resetBulkGrid = () => {
    const baseOrder = templates.length + 1;
    setBulkRows([
      createBlankBulkRow(baseOrder),
      createBlankBulkRow(baseOrder + 1),
      createBlankBulkRow(baseOrder + 2),
      createBlankBulkRow(baseOrder + 3),
      createBlankBulkRow(baseOrder + 4),
    ]);
    setFocusedCell(null);
    setSelectionRange(null);
    setResetConfirmOpen(false);
    enqueueSnackbar('Grid cells reset.', { variant: 'info' });
  };

  const handleRequestReset = () => {
    const hasContent = bulkRows.some(
      (r) =>
        r.requirementName.trim() !== '' ||
        r.description.trim() !== '' ||
        r.documentTypeIds.length > 0
    );
    if (hasContent) {
      setResetConfirmOpen(true);
    } else {
      resetBulkGrid();
    }
  };

  const handleCellCopy = (e: React.ClipboardEvent) => {
    const target = e.target as HTMLInputElement | HTMLTextAreaElement | null;
    if (
      target &&
      typeof target.selectionStart === 'number' &&
      typeof target.selectionEnd === 'number' &&
      target.selectionStart !== target.selectionEnd
    ) {
      // User explicitly highlighted text inside an input; let native copy handle it
      return;
    }

    if (selectionRange) {
      const minR = Math.min(selectionRange.startRow, selectionRange.endRow);
      const maxR = Math.max(selectionRange.startRow, selectionRange.endRow);
      const minC = Math.min(selectionRange.startCol, selectionRange.endCol);
      const maxC = Math.max(selectionRange.startCol, selectionRange.endCol);
      const lines: string[] = [];
      for (let r = minR; r <= maxR; r++) {
        const row = bulkRows[r];
        if (!row) continue;
        const cols: string[] = [];
        for (let c = minC; c <= maxC; c++) {
          cols.push(getCellValueAsText(row, c));
        }
        lines.push(cols.join('\t'));
      }
      if (lines.length > 0) {
        e.preventDefault();
        e.clipboardData.setData('text/plain', lines.join('\n'));
        const isMulti = maxR > minR || maxC > minC;
        enqueueSnackbar(
          isMulti ? `Copied ${lines.length} row(s) from selection.` : 'Copied cell value.',
          { variant: 'info' }
        );
        return;
      }
    }

    if (focusedCell) {
      const row = bulkRows[focusedCell.rowIdx];
      if (row) {
        e.preventDefault();
        const text = getCellValueAsText(row, focusedCell.colIdx);
        e.clipboardData.setData('text/plain', text);
        enqueueSnackbar('Copied cell value.', { variant: 'info' });
      }
    }
  };

  const handleCopyRow = async (row: BulkRow) => {
    const line = [0, 1, 2, 3, 4, 5].map((c) => getCellValueAsText(row, c)).join('\t');
    try {
      await navigator.clipboard.writeText(line);
      enqueueSnackbar('Row copied in Excel format.', { variant: 'success' });
    } catch {
      enqueueSnackbar('Failed to copy row.', { variant: 'error' });
    }
  };

  const handleCopyAllExcel = async () => {
    const targetRows = bulkRows.filter((r) => r.requirementName.trim() !== '');
    const rowsToCopy = targetRows.length > 0 ? targetRows : bulkRows;
    const tsv = rowsToCopy
      .map((row) => [0, 1, 2, 3, 4, 5].map((c) => getCellValueAsText(row, c)).join('\t'))
      .join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      enqueueSnackbar(
        `Copied ${rowsToCopy.length} row(s) to clipboard in Excel format.`,
        { variant: 'success' }
      );
    } catch {
      enqueueSnackbar('Failed to copy grid.', { variant: 'error' });
    }
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent,
    rowIdx: number,
    colIdx: number
  ) => {
    if (e.key === 'ArrowDown' || (e.key === 'Enter' && !e.shiftKey)) {
      const nextKey = `${rowIdx + 1}-${colIdx}`;
      if (cellRefs.current[nextKey]) {
        e.preventDefault();
        cellRefs.current[nextKey]?.focus();
      }
    } else if (e.key === 'ArrowUp') {
      const prevKey = `${rowIdx - 1}-${colIdx}`;
      if (cellRefs.current[prevKey]) {
        e.preventDefault();
        cellRefs.current[prevKey]?.focus();
      }
    }
  };

  const parseExcelPaste = (raw: string): BulkRow[] => {
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    const baseOrder = templates.length + 1;
    const defaultIds = documentTypes[0] ? [documentTypes[0].id] : [];

    return lines.map((line, idx) => {
      const cols = line.split('\t').map((c) => c.trim());
      const reqName = cols[0] ?? '';
      const desc = cols[1] ?? '';
      const mandRaw = (cols[2] ?? '').toLowerCase();
      const isMandatory =
        mandRaw === 'no' || mandRaw === 'false' || mandRaw === 'optional' || mandRaw === '0'
          ? false
          : true;

      let matchedIds: string[] = [];
      if (cols[3]) {
        const tokens = cols[3]
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean);
        matchedIds = documentTypes
          .filter(
            (dt) =>
              tokens.includes(dt.code.toLowerCase()) ||
              tokens.includes(dt.documentTypeName.toLowerCase())
          )
          .map((dt) => dt.id);
      }
      if (matchedIds.length === 0) {
        matchedIds = defaultIds;
      }

      return {
        ...createBlankBulkRow(baseOrder + idx, matchedIds),
        requirementName: reqName,
        description: desc,
        isMandatory,
      };
    });
  };

  const handleApplyPaste = () => {
    const parsed = parseExcelPaste(pasteText);
    if (parsed.length === 0) {
      enqueueSnackbar('No rows found in pasted text.', { variant: 'warning' });
      return;
    }
    setBulkRows((prev) => {
      const nonEmpty = prev.filter((r) => r.requirementName.trim() !== '');
      return [...nonEmpty, ...parsed];
    });
    setPasteText('');
    setPasteDialogOpen(false);
    enqueueSnackbar(`Loaded ${parsed.length} row(s) into the grid.`, {
      variant: 'success',
    });
  };

  const handleSaveBulk = async () => {
    if (!userProfile) return;
    const filledRows = bulkRows.filter((r) => r.requirementName.trim() !== '');
    if (filledRows.length === 0) {
      enqueueSnackbar('Enter at least one Requirement Name before saving.', {
        variant: 'warning',
      });
      return;
    }
    const missingDocType = filledRows.find((r) => r.documentTypeIds.length === 0);
    if (missingDocType) {
      enqueueSnackbar(
        `Please assign at least one Document Type to "${missingDocType.requirementName}".`,
        { variant: 'warning' }
      );
      return;
    }

    setBulkSaving(true);
    try {
      const payload = filledRows.map((r) => {
        const names = r.documentTypeIds
          .map((id) => docTypeMap.get(id)?.documentTypeName ?? '')
          .filter(Boolean);
        return {
          documentTypeIds: r.documentTypeIds,
          documentTypeNames: names,
          documentTypeId: r.documentTypeIds[0] ?? '',
          documentTypeName: names[0] ?? '',
          requirementName: r.requirementName.trim(),
          description: r.description.trim(),
          isMandatory: r.isMandatory,
          displayOrder: r.displayOrder,
          isActive: r.isActive,
        };
      });

      const count = await bulkCreateRequirementTemplates(payload, userProfile);
      enqueueSnackbar(`Successfully saved ${count} requirement template(s).`, {
        variant: 'success',
      });
      setBulkRows([
        createBlankBulkRow(templates.length + count + 1),
        createBlankBulkRow(templates.length + count + 2),
        createBlankBulkRow(templates.length + count + 3),
        createBlankBulkRow(templates.length + count + 4),
        createBlankBulkRow(templates.length + count + 5),
      ]);
      await loadData();
      setTab(0);
    } catch (err) {
      enqueueSnackbar(getReadableErrorMessage(err), { variant: 'error' });
    } finally {
      setBulkSaving(false);
    }
  };

  if (loading) return <SkeletonLoader variant="table" />;

  return (
    <Box>
      <PageHeader
        title="Requirement Templates"
        subtitle="Create reusable requirements and assign them to one or multiple document types, or enter them in bulk using the Excel-like grid."
        actions={
          canConfigure &&
          tab === 0 && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={openCreate}
              disabled={documentTypes.length === 0}
            >
              Add Requirement
            </Button>
          )
        }
      />

      {canConfigure && (
        <Card sx={{ mb: 2.5 }}>
          <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 2 }}>
            <Tab label={`Requirement Templates (${templates.length})`} />
            <Tab label="Bulk Excel Input" />
          </Tabs>
        </Card>
      )}

      {tab === 0 && (
        <>
          <Card sx={{ p: 2, mb: 2.5 }}>
            <FormControl size="small" sx={{ minWidth: 300 }}>
              <InputLabel>Filter by Document Type</InputLabel>
              <Select
                label="Filter by Document Type"
                value={selectedDocTypeId}
                onChange={(e) => setSelectedDocTypeId(e.target.value)}
              >
                <MenuItem value="">All Document Types</MenuItem>
                {documentTypes.map((dt) => (
                  <MenuItem key={dt.id} value={dt.id}>
                    {dt.code} — {dt.documentTypeName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Card>

          <Card>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell width={70}>Order</TableCell>
                    <TableCell>Requirement Name</TableCell>
                    <TableCell>Assigned Document Types</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell width={120}>Type</TableCell>
                    <TableCell width={100}>Status</TableCell>
                    {canConfigure && (
                      <TableCell align="right" width={110}>
                        Actions
                      </TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                        Loading requirement templates...
                      </TableCell>
                    </TableRow>
                  ) : filteredTemplates.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 5 }}>
                        <Typography variant="body2" color="text.secondary">
                          No requirement templates found.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredTemplates.map((t) => {
                      const labels = getTemplateDocTypeLabels(t);
                      return (
                        <TableRow key={t.id} hover>
                          <TableCell>{t.displayOrder}</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>
                            {t.requirementName}
                          </TableCell>
                          <TableCell>
                            <Stack
                              direction="row"
                              spacing={0.5}
                              flexWrap="wrap"
                              useFlexGap
                            >
                              {labels.map((lbl, i) => (
                                <Chip
                                  key={`${t.id}-dt-${i}`}
                                  label={lbl}
                                  size="small"
                                  variant="outlined"
                                />
                              ))}
                            </Stack>
                          </TableCell>
                          <TableCell>{t.description || '—'}</TableCell>
                          <TableCell>
                            <StatusChip
                              label={t.isMandatory ? 'Mandatory' : 'Optional'}
                              hexColor={t.isMandatory ? '#DC2626' : '#0284C7'}
                            />
                          </TableCell>
                          <TableCell>
                            <StatusChip
                              label={t.isActive ? 'Active' : 'Inactive'}
                              hexColor={t.isActive ? '#15803D' : '#64748B'}
                            />
                          </TableCell>
                          {canConfigure && (
                            <TableCell align="right">
                              <Tooltip title="Edit">
                                <IconButton size="small" onClick={() => openEdit(t)}>
                                  <EditOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Delete">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => setDeleteTarget(t)}
                                >
                                  <DeleteOutlineIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </>
      )}

      {tab === 1 && canConfigure && (
        <Card onCopy={handleCellCopy}>
          <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.5}
              justifyContent="space-between"
              alignItems={{ md: 'center' }}
            >
              <Alert severity="info" sx={{ py: 0.25, flex: 1 }}>
                Click any cell to type, use <strong>Tab / Enter / Arrow keys</strong> to
                navigate, or <strong>Ctrl+C / Ctrl+V</strong> on any cell or range to
                copy &amp; paste directly with Excel / Google Sheets.
              </Alert>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ContentCopyOutlinedIcon />}
                  onClick={handleCopyAllExcel}
                >
                  Copy Grid
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ContentPasteOutlinedIcon />}
                  onClick={() => setPasteDialogOpen(true)}
                >
                  Paste from Excel
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={() => addBulkRows(1)}
                >
                  +1 Row
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<PlaylistAddIcon />}
                  onClick={() => addBulkRows(5)}
                >
                  +5 Rows
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={assignAllDocTypesToAllRows}
                  disabled={documentTypes.length === 0}
                >
                  Assign All Docs
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="warning"
                  startIcon={<RestartAltIcon />}
                  onClick={handleRequestReset}
                >
                  Reset Cells
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<SaveOutlinedIcon />}
                  onClick={handleSaveBulk}
                  disabled={bulkSaving || documentTypes.length === 0}
                >
                  {bulkSaving
                    ? 'Saving...'
                    : `Save All (${bulkRows.filter((r) => r.requirementName.trim()).length})`}
                </Button>
              </Stack>
            </Stack>
          </Box>

          <TableContainer sx={{ maxHeight: 560 }}>
            <Table
              size="small"
              stickyHeader
              sx={{
                '& .MuiTableCell-root': {
                  borderRight: '1px solid',
                  borderColor: 'divider',
                  p: 0.75,
                },
                '& .MuiTableCell-root:last-child': {
                  borderRight: 'none',
                },
              }}
            >
              <TableHead>
                <TableRow>
                  <TableCell width={44} align="center">
                    #
                  </TableCell>
                  <TableCell width={80}>Order</TableCell>
                  <TableCell sx={{ minWidth: 220 }}>Requirement Name *</TableCell>
                  <TableCell sx={{ minWidth: 220 }}>Description</TableCell>
                  <TableCell sx={{ minWidth: 250 }}>
                    Assigned Document Types *
                  </TableCell>
                  <TableCell width={95} align="center">
                    Mandatory
                  </TableCell>
                  <TableCell width={80} align="center">
                    Active
                  </TableCell>
                  <TableCell width={82} align="center">
                    Row
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {bulkRows.map((row, idx) => (
                  <TableRow key={row.key} hover>
                    <TableCell align="center" sx={{ color: 'text.secondary', fontSize: 12 }}>
                      {idx + 1}
                    </TableCell>
                    <TableCell
                      onMouseDown={(e) => {
                        setIsDragging(true);
                        selectCell(idx, 0, e.shiftKey);
                      }}
                      onMouseEnter={() => {
                        if (isDragging) selectCell(idx, 0, true);
                      }}
                      onPaste={(e) => handleCellPaste(e, idx, 0)}
                      sx={getCellHighlightSx(idx, 0)}
                    >
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        variant="standard"
                        InputProps={{ disableUnderline: true }}
                        inputRef={(el) => { cellRefs.current[`${idx}-0`] = el; }}
                        onFocus={() => {
                          if (!isDragging) selectCell(idx, 0, false);
                        }}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, 0)}
                        value={row.displayOrder}
                        onChange={(e) =>
                          updateBulkRow(row.key, {
                            displayOrder: Number(e.target.value) || 1,
                          })
                        }
                        sx={{ px: 0.5 }}
                      />
                    </TableCell>
                    <TableCell
                      onMouseDown={(e) => {
                        setIsDragging(true);
                        selectCell(idx, 1, e.shiftKey);
                      }}
                      onMouseEnter={() => {
                        if (isDragging) selectCell(idx, 1, true);
                      }}
                      onPaste={(e) => handleCellPaste(e, idx, 1)}
                      sx={getCellHighlightSx(idx, 1)}
                    >
                      <TextField
                        fullWidth
                        size="small"
                        variant="standard"
                        placeholder="e.g., Valid School ID"
                        InputProps={{ disableUnderline: true }}
                        inputRef={(el) => { cellRefs.current[`${idx}-1`] = el; }}
                        onFocus={() => {
                          if (!isDragging) selectCell(idx, 1, false);
                        }}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, 1)}
                        value={row.requirementName}
                        onChange={(e) =>
                          updateBulkRow(row.key, {
                            requirementName: e.target.value,
                          })
                        }
                        sx={{ px: 0.5 }}
                      />
                    </TableCell>
                    <TableCell
                      onMouseDown={(e) => {
                        setIsDragging(true);
                        selectCell(idx, 2, e.shiftKey);
                      }}
                      onMouseEnter={() => {
                        if (isDragging) selectCell(idx, 2, true);
                      }}
                      onPaste={(e) => handleCellPaste(e, idx, 2)}
                      sx={getCellHighlightSx(idx, 2)}
                    >
                      <TextField
                        fullWidth
                        size="small"
                        variant="standard"
                        placeholder="Optional description"
                        InputProps={{ disableUnderline: true }}
                        inputRef={(el) => { cellRefs.current[`${idx}-2`] = el; }}
                        onFocus={() => {
                          if (!isDragging) selectCell(idx, 2, false);
                        }}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, 2)}
                        value={row.description}
                        onChange={(e) =>
                          updateBulkRow(row.key, { description: e.target.value })
                        }
                        sx={{ px: 0.5 }}
                      />
                    </TableCell>
                    <TableCell
                      tabIndex={0}
                      onMouseDown={(e) => {
                        setIsDragging(true);
                        selectCell(idx, 3, e.shiftKey);
                      }}
                      onMouseEnter={() => {
                        if (isDragging) selectCell(idx, 3, true);
                      }}
                      onFocus={() => {
                        if (!isDragging) selectCell(idx, 3, false);
                      }}
                      onPaste={(e) => handleCellPaste(e, idx, 3)}
                      sx={getCellHighlightSx(idx, 3)}
                    >
                      <Select
                        multiple
                        fullWidth
                        size="small"
                        variant="standard"
                        disableUnderline
                        displayEmpty
                        value={row.documentTypeIds}
                        onFocus={() => selectCell(idx, 3, false)}
                        onChange={(e) =>
                          updateBulkRow(row.key, {
                            documentTypeIds: e.target.value as string[],
                          })
                        }
                        renderValue={(selected) =>
                          selected.length === 0 ? (
                            <Typography variant="caption" color="text.disabled">
                              Select or paste codes...
                            </Typography>
                          ) : (
                            selected
                              .map((id) => docTypeMap.get(id)?.code || id)
                              .join(', ')
                          )
                        }
                        sx={{ px: 0.5 }}
                      >
                        {documentTypes.map((dt) => (
                          <MenuItem key={dt.id} value={dt.id}>
                            <Checkbox checked={row.documentTypeIds.includes(dt.id)} />
                            <ListItemText
                              primary={`${dt.code} — ${dt.documentTypeName}`}
                            />
                          </MenuItem>
                        ))}
                      </Select>
                    </TableCell>
                    <TableCell
                      align="center"
                      tabIndex={0}
                      onMouseDown={(e) => {
                        setIsDragging(true);
                        selectCell(idx, 4, e.shiftKey);
                      }}
                      onMouseEnter={() => {
                        if (isDragging) selectCell(idx, 4, true);
                      }}
                      onFocus={() => {
                        if (!isDragging) selectCell(idx, 4, false);
                      }}
                      onPaste={(e) => handleCellPaste(e, idx, 4)}
                      sx={getCellHighlightSx(idx, 4)}
                    >
                      <Checkbox
                        size="small"
                        checked={row.isMandatory}
                        onFocus={() => selectCell(idx, 4, false)}
                        onChange={(e) =>
                          updateBulkRow(row.key, { isMandatory: e.target.checked })
                        }
                      />
                    </TableCell>
                    <TableCell
                      align="center"
                      tabIndex={0}
                      onMouseDown={(e) => {
                        setIsDragging(true);
                        selectCell(idx, 5, e.shiftKey);
                      }}
                      onMouseEnter={() => {
                        if (isDragging) selectCell(idx, 5, true);
                      }}
                      onFocus={() => {
                        if (!isDragging) selectCell(idx, 5, false);
                      }}
                      onPaste={(e) => handleCellPaste(e, idx, 5)}
                      sx={getCellHighlightSx(idx, 5)}
                    >
                      <Checkbox
                        size="small"
                        checked={row.isActive}
                        onFocus={() => selectCell(idx, 5, false)}
                        onChange={(e) =>
                          updateBulkRow(row.key, { isActive: e.target.checked })
                        }
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Stack direction="row" spacing={0.25} justifyContent="center">
                        <Tooltip title="Copy row">
                          <IconButton size="small" onClick={() => handleCopyRow(row)}>
                            <ContentCopyOutlinedIcon sx={{ fontSize: 15 }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Remove row">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => removeBulkRow(row.key)}
                            disabled={bulkRows.length <= 1}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {/* Single Add/Edit Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editing ? 'Edit Requirement Template' : 'Add Reusable Requirement'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <Box>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 0.75 }}
              >
                <Typography variant="caption" color="text.secondary">
                  Assign this requirement to one or more document types
                </Typography>
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    onClick={() =>
                      setForm({
                        ...form,
                        documentTypeIds: documentTypes.map((d) => d.id),
                      })
                    }
                  >
                    Select All
                  </Button>
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => setForm({ ...form, documentTypeIds: [] })}
                  >
                    Clear
                  </Button>
                </Stack>
              </Stack>
              <FormControl fullWidth required>
                <InputLabel>Assigned Document Types</InputLabel>
                <Select
                  multiple
                  value={form.documentTypeIds}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      documentTypeIds: e.target.value as string[],
                    })
                  }
                  input={<OutlinedInput label="Assigned Document Types" />}
                  renderValue={(selected) =>
                    selected
                      .map((id) => {
                        const dt = docTypeMap.get(id);
                        return dt ? dt.code || dt.documentTypeName : id;
                      })
                      .join(', ')
                  }
                >
                  {documentTypes.map((dt) => (
                    <MenuItem key={dt.id} value={dt.id}>
                      <Checkbox checked={form.documentTypeIds.includes(dt.id)} />
                      <ListItemText primary={`${dt.code} — ${dt.documentTypeName}`} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>
            <TextField
              required
              label="Requirement Name"
              value={form.requirementName}
              onChange={(e) => setForm({ ...form, requirementName: e.target.value })}
            />
            <TextField
              label="Description"
              multiline
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
            <TextField
              type="number"
              label="Display Order"
              value={form.displayOrder}
              onChange={(e) =>
                setForm({ ...form, displayOrder: Number(e.target.value) || 1 })
              }
            />
            <Stack direction="row" spacing={3}>
              <FormControlLabel
                control={
                  <Switch
                    checked={form.isMandatory}
                    onChange={(e) =>
                      setForm({ ...form, isMandatory: e.target.checked })
                    }
                  />
                }
                label="Mandatory"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                }
                label="Active"
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} color="inherit">
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Paste from Excel Dialog */}
      <Dialog
        open={pasteDialogOpen}
        onClose={() => setPasteDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Paste Rows from Excel / Google Sheets</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Copy cells from Excel or Google Sheets in tab-separated format with columns:
            <br />
            <strong>Requirement Name</strong> | <strong>Description</strong> |{' '}
            <strong>Mandatory (Yes/No)</strong> |{' '}
            <strong>Doc Codes (e.g. TOR, COE)</strong>
          </Typography>
          <TextField
            fullWidth
            multiline
            rows={7}
            placeholder={'Valid School ID\tPresentation of valid ID\tYes\tTOR, COE, COG\nClearance\tSigned clearance\tYes\tTOR, CTC'}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPasteDialogOpen(false)} color="inherit">
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleApplyPaste}
            disabled={!pasteText.trim()}
          >
            Load into Grid
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Requirement Template"
        message={`Delete "${deleteTarget?.requirementName}" from future requests? Existing requests will keep their snapshot.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset Spreadsheet Cells"
        message="Clear all unsaved entries in the Bulk Excel Input grid and reset to 5 blank rows?"
        confirmLabel="Reset Cells"
        confirmColor="warning"
        onConfirm={resetBulkGrid}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </Box>
  );
};
