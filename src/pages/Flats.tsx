import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, ChevronDown, ChevronUp, DoorOpen, Download, Home, ListPlus, Plus, Trash, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import AddManyFlats from '../components/Flats/AddManyFlats';
import ImportFlatsModal from '../components/Flats/ImportFlatsModal';
import DashboardLayout from '../components/layout/DashboardLayout';
import LoadFailed from '../components/ui/LoadFailed';
import { PlanButton } from '../components/ui/PlanButton';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import FilterTabs from '../components/ui/FilterTabs';
import Input from '../components/ui/Input';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import Modal, { ModalFooter } from '../components/ui/Modal';
import PageHeader from '../components/ui/PageHeader';
import PersonCell from '../components/ui/PersonCell';
import Pagination from '../components/ui/Pagination';
import Select from '../components/ui/Select';
import SearchBox from '../components/ui/SearchBox';
import Totals from '../components/ui/Totals';
import { useDebounce } from '../hooks/useDebounce';
import { useFlatStatuses } from '../hooks/useFlats';
import { useSetupProgress } from '../hooks/useSetupProgress';
import { useKeyboardShortcut } from '../hooks/useKeyboardShortcut';
import { useMaintenanceConfig } from '../hooks/useSocieties';
import { exportCsv as exportCsvLib } from '../lib/exportCsv';
import { logger } from '../lib/logger';
import { amountError, amountField, apiMessage, emailField, mobileField } from '../lib/validation';

const nameField = z.string().trim().max(100, 'Use not more than 100 characters.');

const flatSchema = z.object({
  flatNumber: z.string().trim().min(1, 'Enter the flat number.').max(50, 'Use not more than 50 characters.'),
  ownerName: nameField,
  ownerEmail: emailField,
  ownerPhone: mobileField,
  tenantName: nameField,
  tenantEmail: emailField,
  tenantPhone: mobileField,
  maintenanceAmount: amountField,
  statusCode: z.string().min(1, 'Choose who lives there.'),
  oldDuesType: z.enum(['none', 'dues', 'advance']),
  oldDues: z.string(),
}).superRefine((data, ctx) => {
  const message = data.oldDuesType === 'none' ? '' : amountError(data.oldDues);
  if (message) ctx.addIssue({ code: 'custom', path: ['oldDues'], message });
});

type FlatFormData = z.infer<typeof flatSchema>;

import { useQueryClient } from '@tanstack/react-query';
import { billingApi } from '../api/billingApi';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../contexts/AuthProvider';
import { useApiErrorToast } from '../hooks/useApiErrorHandler';
import { useCreateFlat, useDeleteFlat, useFlats, useUpdateFlat } from '../hooks/useFlats';
import { collectUserRoles, isAdminRole } from '../types/roles';

// We'll map API FlatDto to the UI model used below
type UIFLat = {
  publicId: string;
  flatNumber: string;
  ownerName?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  tenantName?: string;
  tenantEmail?: string;
  tenantPhone?: string;
  maintenanceAmount: number;
  // UI display name for status
  status: string;
  // status code (occupied, vacant, rented)
  statusCode?: string;
  // numeric status id saved in DB
  statusId?: number;
  createdAt?: string;
};

const isVacant = (status: string) => /vacant/i.test(status);
const isTenant = (status: string) => /tenant|rent/i.test(status);

export default function Flats() {
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState<'flatNumber' | 'ownerName'>('flatNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const toggleSort = (field: 'flatNumber' | 'ownerName') => {
    if (sortBy === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortDir('asc');
    }
  };

  const SortHead = ({ label, field }: { label: string; field: typeof sortBy }) => (
    <th className="text-left" aria-sort={sortBy === field ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort(field)}>
        {label}
        {sortBy === field && (sortDir === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />)}
      </button>
    </th>
  );

  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddMany, setShowAddMany] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedFlat, setSelectedFlat] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null); // For business rule errors
  const [showPostCreateChoice, setShowPostCreateChoice] = useState(false);
  const [lastCreatedFlatLabel, setLastCreatedFlatLabel] = useState('Flat');
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));
  const navigate = useNavigate();

  const { data: apiFlats, isLoading: apiFlatsLoading, isError: flatsFailed, refetch: refetchFlats } = useFlats();
  const setupProgress = useSetupProgress();

  const queryClient = useQueryClient();
  const createFlat = useCreateFlat();
  const updateFlat = useUpdateFlat();
  const deleteFlat = useDeleteFlat();

  const { data: statuses } = useFlatStatuses();
  const { data: maintenanceConfig } = useMaintenanceConfig(user?.societyPublicId || '');
  const { showToast } = useToast();
  const { showErrorToast } = useApiErrorToast();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UIFLat | null>(null);

  // Ensure arrays are always arrays (memoized to prevent infinite re-render loops)
  const safeStatuses = useMemo(() => Array.isArray(statuses) ? statuses : [], [statuses]);
  const safeApiFlats = useMemo(() => Array.isArray(apiFlats) ? apiFlats : [], [apiFlats]);
  const pendingOpeningBalance = !setupProgress.isLoading
    && setupProgress.isOpeningBalancePending
    && safeApiFlats.length > 0;

  // A flat added after the opening balance can bring its own old dues.
  const canAddOldDues = !isEditing && !setupProgress.isLoading && !setupProgress.isOpeningBalancePending;

  const normalizeFlatNo = (value: string) => value.trim().toUpperCase();

  const statusOptions = useMemo(() => {
    const deduped = safeStatuses.filter(
      (item, index, arr) => arr.findIndex((x) => x.code === item.code) === index
    );
    return deduped.map((s) => ({ value: s.code, label: s.displayName }));
  }, [safeStatuses]);

  // Resolve the status code for a flat, trying multiple fallback strategies
  // since the API may return statusId, statusName, or statusCode depending on the endpoint
  const resolveStatusCode = (flat: UIFLat) => {
    if (flat.statusCode) return flat.statusCode;

    const byId = safeStatuses.find((s) => s.id === flat.statusId);
    if (byId?.code) return byId.code;

    const normalizedStatus = (flat.status || '').trim().toLowerCase();
    const byDisplayName = safeStatuses.find(
      (s) => s.displayName.trim().toLowerCase() === normalizedStatus
    );
    if (byDisplayName?.code) return byDisplayName.code;

    const byCode = safeStatuses.find(
      (s) => s.code.trim().toLowerCase() === normalizedStatus
    );
    return byCode?.code || '';
  };

  // explicit empty form baseline
  const emptyForm: FlatFormData = {
    flatNumber: '',
    ownerName: '',
    ownerEmail: '',
    ownerPhone: '',
    tenantName: '',
    tenantEmail: '',
    tenantPhone: '',
    maintenanceAmount: '',
    statusCode: '',
    oldDuesType: 'none',
    oldDues: '',
  };

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
    setError,
    watch,
  } = useForm<FlatFormData>({
    resolver: zodResolver(flatSchema),
    defaultValues: emptyForm,
  });

  // Tenant details show only when a tenant lives there. If the list has no such choice, they always show.
  const noTenant = ['owner_occupied', 'occupied', 'vacant', ''];
  const isRented = !noTenant.includes(watch('statusCode') ?? '')
    || Boolean(selectedFlat?.tenantName)
    || statusOptions.every((s) => noTenant.includes(s.value));

  // helper to open add modal with a clean form
  const openAddModal = () => {
    setShowPostCreateChoice(false);
    setIsEditing(false);
    setSelectedFlat(null);
    reset({
      ...emptyForm,
      maintenanceAmount: maintenanceConfig?.defaultMonthlyCharge
        ? String(maintenanceConfig.defaultMonthlyCharge)
        : '',
      statusCode: statusOptions.some((s) => s.value === 'owner_occupied') ? 'owner_occupied' : '',
    });
    setShowAddModal(true);
  };

  const openEditModal = (flat: UIFLat) => {
    setSelectedFlat(flat);
    reset({
      ...emptyForm,
      flatNumber: flat.flatNumber,
      ownerName: flat.ownerName ?? '',
      ownerEmail: flat.ownerEmail ?? '',
      ownerPhone: flat.ownerPhone ?? '',
      tenantName: flat.tenantName ?? '',
      tenantEmail: flat.tenantEmail ?? '',
      tenantPhone: flat.tenantPhone ?? '',
      maintenanceAmount: String(flat.maintenanceAmount),
      statusCode: resolveStatusCode(flat),
    });
    setIsEditing(true);
    setShowAddModal(true);
  };

  useKeyboardShortcut('n', () => {
    if (!isAdmin) return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    openAddModal();
  });

  const onSubmit = async (data: FlatFormData) => {
    setFormError(null); // Clear previous error
    try {
      if (!user) throw new Error('User not authenticated');

      const enteredFlatNo = normalizeFlatNo(data.flatNumber);
      const editingPublicId = isEditing ? selectedFlat?.publicId : null;

      const duplicateFlatNo = safeApiFlats.some(
        (f) => f.publicId !== editingPublicId && normalizeFlatNo(f.flatNo) === enteredFlatNo
      );
      if (duplicateFlatNo) {
        setError('flatNumber', { message: 'This flat number is already added.' });
        return;
      }

      let selectedStatusCode: string | undefined;
      if (data.statusCode) {
        selectedStatusCode = data.statusCode;
      } else if (statuses && statuses.length) {
        const def = statuses.find(s => s.code === 'occupied');
        selectedStatusCode = def?.code;
      }

      if (isEditing && selectedFlat?.publicId) {
        // An empty field is sent as empty, so it is cleared.
        const payload = {
          publicId: selectedFlat.publicId,
          flatNo: enteredFlatNo,
          ownerName: data.ownerName,
          contactMobile: data.ownerPhone,
          contactEmail: data.ownerEmail,
          tenantName: data.tenantName,
          tenantMobile: data.tenantPhone,
          tenantEmail: data.tenantEmail,
          maintenanceAmount: Number(data.maintenanceAmount),
          statusCode: selectedStatusCode,
        };
        await updateFlat.mutateAsync(payload as any);
        setShowAddModal(false);
        setIsEditing(false);
        setSelectedFlat(null);
        reset(emptyForm);
        showToast('Flat updated successfully', 'success');
      } else {
        const payload = {
          flatNo: enteredFlatNo,
          ownerName: data.ownerName || undefined,
          contactMobile: data.ownerPhone || undefined,
          contactEmail: data.ownerEmail || undefined,
          tenantName: data.tenantName || undefined,
          tenantMobile: data.tenantPhone || undefined,
          tenantEmail: data.tenantEmail || undefined,
          maintenanceAmount: Number(data.maintenanceAmount),
          statusCode: selectedStatusCode,
          oldDues: data.oldDuesType === 'none' ? undefined : Number(data.oldDues) * (data.oldDuesType === 'advance' ? -1 : 1),
        };
        const created = await createFlat.mutateAsync(payload as any);

        setShowAddModal(false);
        reset(emptyForm);

        const flatLabel = created?.flatNo ? `Flat ${created.flatNo}` : 'Flat';
        setLastCreatedFlatLabel(flatLabel);
        setShowPostCreateChoice(true);

        logger.log('[Flats] createFlat response:', created);

        // Trigger billing generation for the newly created flat so it appears
        // in the current period's billing cycle immediately
        if (isAdmin && created?.publicId) {
          logger.log('[Flats] Triggering billing generation for flatPublicId:', created.publicId);
          try {
            await billingApi.generateForFlat({ flatPublicId: created.publicId });
            // Re-invalidate flats so the table picks up the generated bill's totalOutstanding
            queryClient.invalidateQueries({ queryKey: ['flats'] });
            queryClient.invalidateQueries({ queryKey: ['billing-status'] });
            queryClient.invalidateQueries({ queryKey: ['maintenance-payments'] });
          } catch (billingErr) {
            // Billing generation failure is non-critical — the flat was created successfully
            logger.log('[Flats] Billing generation failed:', billingErr);
          }
        } else {
          logger.log('[Flats] Skipping billing generation — no publicId on created object:', created);
        }
        showToast(`${flatLabel} added`, 'success');
      }
    } catch (error: any) {
      setFormError(apiMessage(error));
    }
  };

  // Map API flats to the UI model — derived directly from server state, no local copy needed.
  // Resolves the status display name by matching statusId or statusName against the statuses list.
  const flats = useMemo<UIFLat[]>(() => {
    if (!safeApiFlats.length) return [];
    logger.log(`[Flats] Mapping ${safeApiFlats.length} API flats to UI model`);
    return safeApiFlats.map((f) => {
      const matchingStatus = safeStatuses.find(
        (s) => s.id === f.statusId || s.displayName === f.statusName
      );
      return {
        publicId: f.publicId,
        flatNumber: f.flatNo,
        ownerName: f.ownerName,
        ownerEmail: f.contactEmail ?? '',
        ownerPhone: f.contactMobile,
        tenantName: (f as any).tenantName,
        tenantEmail: (f as any).tenantEmail,
        tenantPhone: (f as any).tenantMobile,
        maintenanceAmount: f.maintenanceAmount,
        status: f.statusName || matchingStatus?.displayName || '',
        statusCode: matchingStatus?.code,
        statusId: f.statusId,
        createdAt: (f as any).createdAt,
      } as UIFLat;
    });
  }, [safeApiFlats, safeStatuses]);

  // Filter, sort and paginate
  const processed = useMemo(() =>
    flats.filter(flat => {
      if (statusFilter !== 'all' && flat.status !== statusFilter) return false;
      const q = debouncedSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        flat.flatNumber.toLowerCase().includes(q) ||
        (flat.ownerName || '').toLowerCase().includes(q) ||
        (flat.ownerEmail || '').toLowerCase().includes(q) ||
        (flat.ownerPhone || '').toLowerCase().includes(q) ||
        (flat.tenantName || '').toLowerCase().includes(q) ||
        (flat.tenantPhone || '').toLowerCase().includes(q)
      );
    }).sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'flatNumber') {
        cmp = a.flatNumber.localeCompare(b.flatNumber, undefined, { numeric: true });
      } else if (sortBy === 'ownerName') {
        cmp = (a.ownerName || '').localeCompare(b.ownerName || '');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    }),
    [flats, statusFilter, debouncedSearch, sortBy, sortDir]
  );

  // Which kind of living each status is, from its name.
  const vacant = flats.filter((f) => isVacant(f.status)).length;
  const withTenant = flats.filter((f) => !isVacant(f.status) && (isTenant(f.status) || f.tenantName)).length;
  const statusTabs = [...new Set(flats.map((f) => f.status).filter(Boolean))].map((s) => ({ key: s, label: s, count: flats.filter((f) => f.status === s).length }));

  const total = processed.length;
  const start = page * pageSize;
  const paged = useMemo(() => processed.slice(start, start + pageSize), [processed, start, pageSize]);

  const exportCsv = () => {
    // Export all currently filtered/sorted rows (not just the current page)
    const rows = processed;
    if (!rows || rows.length === 0) {
      showToast('No flats to download', 'info');
      return;
    }
    const headers = ['Flat', 'Owner', 'Owner phone', 'Owner email', 'Tenant', 'Tenant phone', 'Occupied by', 'Monthly maintenance'];
    const rowsData = rows.map(r => ({
      'Flat': r.flatNumber,
      'Owner': r.ownerName,
      'Owner phone': r.ownerPhone,
      'Owner email': r.ownerEmail,
      'Tenant': r.tenantName,
      'Tenant phone': r.tenantPhone,
      'Occupied by': r.status,
      'Monthly maintenance': r.maintenanceAmount,
    }));

    exportCsvLib(rowsData, headers, 'flats.csv');
    showToast('List downloaded', 'success');
  };

  return (
    <DashboardLayout title="Flats">
      <div>
        <div className="space-y-6">
          <PageHeader
            title="Flats"
            description="Owner and tenant details of every flat"
            actions={
              <>
                <Button variant="outline" onClick={exportCsv} disabled={flats.length === 0}><Download className="h-4 w-4" />Download</Button>
                {isAdmin && <PlanButton variant="outline" onClick={() => setShowImportModal(true)}><Upload className="h-4 w-4" />Import from Excel</PlanButton>}
                {isAdmin && <PlanButton variant="outline" onClick={() => setShowAddMany(true)}><ListPlus className="h-4 w-4" />Add many</PlanButton>}
                {isAdmin && <PlanButton onClick={openAddModal}><Plus className="h-4 w-4" />Add flat</PlanButton>}
              </>
            }
          />

          {pendingOpeningBalance && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 dark:border-emerald-900 dark:bg-emerald-950/30">
              <p className="text-[15px] text-emerald-950 dark:text-emerald-100">
                {showPostCreateChoice ? `${lastCreatedFlatLabel} added. ` : ''}When all flats are added, enter the opening balance.
              </p>
              <Button variant="outline" size="sm" onClick={() => navigate('/setup')}>Continue setup</Button>
            </div>
          )}

          {flats.length > 0 && (
            <Totals items={[
              { label: 'Total flats', value: String(flats.length), icon: Building2, note: 'In your society' },
              { label: 'Occupied', value: String(flats.length - vacant), icon: Home, note: `${flats.length - vacant - withTenant} by owners, ${withTenant} by tenants` },
              { label: 'Vacant', value: String(vacant), icon: DoorOpen, note: vacant === 0 ? 'No empty flats' : 'Empty now' },
            ]} />
          )}

          {flatsFailed && !apiFlats ? <LoadFailed what="the flats" onRetry={refetchFlats} /> : <div className="card overflow-hidden p-0">
            {flats.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <FilterTabs label="Occupied by" value={statusFilter} onChange={(s) => { setStatusFilter(s); setPage(0); }} tabs={[{ key: 'all', label: 'All flats', count: flats.length }, ...statusTabs]} />
                <SearchBox placeholder="Search flat, name or phone" value={searchQuery} onChange={setSearchQuery} />
              </div>
            )}
            {apiFlatsLoading ? (
              <div className="py-20">
                <LoadingSpinner centered />
              </div>
            ) : (!flats || flats.length === 0) ? (
              <div className="py-16">
                <EmptyState title="No flats yet" description={isAdmin ? 'Add many together, such as 101 to 104, or import them from Excel.' : 'Your admin has not added any flats yet.'} />
              </div>
            ) : processed.length === 0 ? (
              <p className="py-12 text-center text-[15px]">No flat matches your search.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="table">
                    <thead>
                      <tr>
                        <SortHead label="Flat" field="flatNumber" />
                        <SortHead label="Owner" field="ownerName" />
                        <th className="hidden sm:table-cell text-left">Tenant</th>
                        <th className="text-left">Occupied by</th>
                        <th><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {paged.map((flat) => (
                        <tr key={flat.publicId}>
                          <td><Link to={`/flats/${flat.publicId}/ledger`} className="font-semibold text-primary hover:underline">{flat.flatNumber}</Link></td>
                          <td><PersonCell name={flat.ownerName} note={flat.ownerPhone} /></td>
                          <td className="hidden sm:table-cell"><PersonCell name={flat.tenantName} note={flat.tenantPhone} /></td>
                          <td>{flat.status ? <Badge variant={isVacant(flat.status) ? 'neutral' : isTenant(flat.status) ? 'info' : 'success'}>{flat.status}</Badge> : '—'}</td>
                          <td className="whitespace-nowrap text-right">
                            <Link to={`/flats/${flat.publicId}/ledger`} className="btn btn-ghost btn-sm hidden text-primary sm:inline-flex">View</Link>
                            {isAdmin && (
                              <>
                                <PlanButton variant="ghost" size="sm" aria-label={`Edit ${flat.flatNumber}`} onClick={() => openEditModal(flat)}>Edit</PlanButton>
                                <PlanButton variant="ghost" size="sm" aria-label={`Delete ${flat.flatNumber}`} onClick={() => { setDeleteTarget(flat); setShowDeleteModal(true); }}>
                                  <Trash className="h-4 w-4" />
                                </PlanButton>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {total > 10 && (
                <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                  <Pagination page={page} pageSize={pageSize} total={total} onPageChange={(p) => setPage(p)} onPageSizeChange={(s) => { setPageSize(s); setPage(0); }} />
                </div>
                )}
              </>
            )}
          </div>}
        </div>

        {isAdmin && (
          <Modal
            isOpen={showAddModal}
            onClose={() => {
              setShowAddModal(false);
              reset(emptyForm);
              setIsEditing(false);
              setSelectedFlat(null);
            }}
            title={isEditing ? `Edit flat ${selectedFlat?.flatNumber ?? ''}` : 'Add flat'}
            size="md"
          >
            <form id="flat-form" noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {formError && (
                <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-[15px] text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{formError}</p>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Input label="Flat number" placeholder="For example: 101" error={errors.flatNumber?.message} {...register('flatNumber')} />
                <Input label="Monthly maintenance (₹)" type="number" step="0.01" error={errors.maintenanceAmount?.message} {...register('maintenanceAmount')} />
                <Input label="Owner name (optional)" error={errors.ownerName?.message} {...register('ownerName')} />
                <Input label="Owner phone (optional)" type="tel" placeholder="10 digits" error={errors.ownerPhone?.message} {...register('ownerPhone')} />
                <Input label="Owner email (optional)" type="email" error={errors.ownerEmail?.message} {...register('ownerEmail')} />
                <Select label="Occupied by" options={[{ value: '', label: 'Choose' }, ...statusOptions]} error={errors.statusCode?.message} {...register('statusCode')} />
                {isRented && (
                  <>
                    <Input label="Tenant name" error={errors.tenantName?.message} {...register('tenantName')} />
                    <Input label="Tenant phone" type="tel" placeholder="10 digits" error={errors.tenantPhone?.message} {...register('tenantPhone')} />
                    <Input label="Tenant email (optional)" type="email" error={errors.tenantEmail?.message} {...register('tenantEmail')} />
                  </>
                )}
                {canAddOldDues && (
                  <>
                    <Select label="Money from before" options={[{ value: 'none', label: 'Nothing old' }, { value: 'dues', label: 'Has old dues' }, { value: 'advance', label: 'Has paid advance' }]} {...register('oldDuesType')} />
                    {watch('oldDuesType') !== 'none' && <Input label={watch('oldDuesType') === 'dues' ? 'Old dues (₹)' : 'Advance (₹)'} type="number" step="0.01" error={errors.oldDues?.message} {...register('oldDues')} />}
                  </>
                )}
              </div>
            </form>
            <ModalFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setShowAddModal(false);
                  reset(emptyForm);
                  setIsEditing(false);
                  setSelectedFlat(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="flat-form"
                disabled={isSubmitting || (isEditing ? updateFlat.isPending : createFlat.isPending)}
              >
                {isEditing
                  ? (updateFlat.isPending ? 'Saving...' : (isSubmitting ? 'Saving...' : 'Save'))
                  : (createFlat.isPending || isSubmitting ? 'Saving...' : 'Save')}
              </Button>
            </ModalFooter>
          </Modal>
        )}

        {isAdmin && (
          <Modal
            isOpen={showDeleteModal}
            onClose={() => {
              setShowDeleteModal(false);
              setDeleteTarget(null);
            }}
            title="Delete Flat"
            size="sm"
          >
            <div className="py-4 px-4 sm:px-6">
              <p className="text-sm text-gray-700 dark:text-gray-300">Are you sure you want to delete <strong>{deleteTarget?.flatNumber}</strong>? This action cannot be undone.</p>
            </div>
            <ModalFooter>
              <Button
                variant="outline"
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteTarget(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={deleteFlat.isPending}
                onClick={async () => {
                  if (!deleteTarget) return;
                  try {
                    await deleteFlat.mutateAsync(deleteTarget.publicId ?? '');
                    showToast('Flat deleted', 'success');
                    setShowDeleteModal(false);
                    setDeleteTarget(null);
                  } catch (err: any) {
                    const errorData = err?.response?.data;
                    if (errorData) {
                      showErrorToast({
                        ok: false,
                        message: errorData.message || 'Failed to delete flat',
                        code: errorData.code,
                        fieldErrors: errorData.errors?.reduce(
                          (acc: any, errItem: any) => {
                            acc[errItem.field] = errItem.messages;
                            return acc;
                          },
                          {}
                        ),
                        traceId: errorData.traceId,
                      });
                    } else {
                      showToast('Failed to delete flat', 'error');
                    }
                  }
                }}
              >
                {deleteFlat.isPending ? 'Deleting...' : 'Delete'}
              </Button>
            </ModalFooter>
          </Modal>
        )}

        {showAddMany && <AddManyFlats existing={safeApiFlats.map((f) => f.flatNo)} monthlyAmount={maintenanceConfig?.defaultMonthlyCharge} onClose={() => setShowAddMany(false)} />}

        {isAdmin && (
          <ImportFlatsModal
            isOpen={showImportModal}
            onClose={() => setShowImportModal(false)}
            onSuccess={() => {
              setShowImportModal(false);
            }}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
