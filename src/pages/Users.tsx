import { useOpenFromLink } from '../hooks/useOpenFromLink';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Clock, Copy, KeyRound, Plus, ShieldCheck, Trash, Users as UsersIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FlatDto } from '../api/flatsApi';
import { User, usersApi } from '../api/usersApi';
import DashboardLayout from '../components/layout/DashboardLayout';
import LoadFailed from '../components/ui/LoadFailed';
import { PlanButton } from '../components/ui/PlanButton';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Modal, { ModalFooter } from '../components/ui/Modal';
import PageHeader from '../components/ui/PageHeader';
import PersonCell from '../components/ui/PersonCell';
import SearchBox from '../components/ui/SearchBox';
import Select from '../components/ui/Select';
import Totals from '../components/ui/Totals';
import { useToast } from '../components/ui/Toast';
import { useApiErrorToast } from '../hooks/useApiErrorHandler';
import { useFlats } from '../hooks/useFlats';
import { useCreateUser, useUsers } from '../hooks/useUsers';
import { AlertMessages } from '../lib/alertMessages';
import { formatDate } from '../lib/utils';
import { ROLE_DISPLAY_TO_CODE, ROLE_LABELS, RoleCode, collectUserRoles, isAdminRole } from '../types/roles';

/* =====================================================
   ROLE CONFIGURATION
===================================================== */

/** Dropdown options for the role selector — derived entirely from enums, never hardcoded */
const ROLE_OPTIONS = (Object.values(RoleCode) as RoleCode[]).map(code => ({
  value: code,
  label: ROLE_LABELS[code],
}));

/* =====================================================
   COMPONENT
===================================================== */

import { useAuth } from '../contexts/AuthProvider';

export default function Users() {
  const [showModal, setShowModal] = useState(false);
  useOpenFromLink(true, () => setShowModal(true));
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showCredentialsModal, setShowCredentialsModal] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{ loginId: string; password: string; name: string } | null>(null);
  const [copiedField, setCopiedField] = useState<'login' | 'password' | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // form state
  // General/business-rule error shown in the top banner
  const [formError, setFormError] = useState<string | null>(null);
  // Per-field inline errors
  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRoleCode, setSelectedRoleCode] = useState<RoleCode>(RoleCode.VIEWER); // default role
  const [selectedFlatPublicId, setSelectedFlatPublicId] = useState<string>('');

  // API hooks
  const { data: usersData, isLoading, isError, refetch } = useUsers();
  const createUserMutation = useCreateUser();
  const { showToast } = useToast();
  const { showErrorToast } = useApiErrorToast();
  const queryClient = useQueryClient();
  const { data: flatsData = [] } = useFlats();
  const users = (usersData || []) as User[];
  const flats = (flatsData || []) as FlatDto[];
  const { user } = useAuth();
  const isAdmin = isAdminRole(collectUserRoles(user));

  /* =====================================================
     HELPER FUNCTIONS
  ===================================================== */

  // Auto-populate email and mobile when a flat owner is selected
  const handleFlatSelection = (flatPublicId: string) => {
    setSelectedFlatPublicId(flatPublicId);
    const selectedFlat = flats.find(f => f.publicId === flatPublicId);
    if (selectedFlat) {
      setName(selectedFlat.ownerName || '');
      setEmail(selectedFlat.contactEmail || '');
      setMobile(selectedFlat.contactMobile || '');
    }
  };

  // Create dropdown options from flats
  const flatOwnerOptions = [
    { value: '', label: 'Not from the flats list' },
    ...flats.map(flat => ({ value: flat.publicId, label: `${flat.flatNo} - ${flat.ownerName || ''}` })),
  ];

  const normalizeMobile = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    return digits;
  };

  const normalizeEmail = (value: string) => value.trim().toLowerCase();

  const applyApiFieldErrors = (errors: Array<{ field?: string; messages?: string[] }> | undefined) => {
    if (!errors?.length) return false;
    let hasFieldError = false;

    errors.forEach((err) => {
      const field = (err.field || '').toLowerCase();
      const message = err.messages?.[0];
      if (!message) return;

      if (field.includes('name')) {
        setNameError(message);
        hasFieldError = true;
      } else if (field.includes('email')) {
        setEmailError(message);
        hasFieldError = true;
      } else if (field.includes('mobile')) {
        setMobileError(message);
        hasFieldError = true;
      } else if (field.includes('password')) {
        setPasswordError(message);
        hasFieldError = true;
      }
    });

    return hasFieldError;
  };

  /* =====================================================
     CREATE USER
  ===================================================== */

  async function createUser() {
    setFormError(null);
    setNameError(null);
    setEmailError(null);
    setMobileError(null);
    setPasswordError(null);
    if (!name.trim()) {
      setNameError('Full name is required.');
      return;
    }
    if (!email.trim() && !username.trim()) {
      setFormError('Enter an email or a username. They need one to log in.');
      return;
    }
    if (!password.trim()) {
      setPasswordError('Password is required.');
      return;
    }

    const normalizedMobile = normalizeMobile(mobile || '');
    const normalizedEmail = normalizeEmail(email || '');

    if (normalizedEmail) {
      const hasDuplicateEmail = users.some(
        (u) => normalizeEmail(u.email || '') === normalizedEmail
      );
      if (hasDuplicateEmail) {
        setEmailError('This email is already used by another user.');
        return;
      }
    }

    if (normalizedMobile) {
      const hasDuplicateMobile = users.some(
        (u) => normalizeMobile(u.mobile || '') === normalizedMobile
      );
      if (hasDuplicateMobile) {
        setMobileError('This mobile number is already used by another user.');
        return;
      }
    }

    if (normalizedMobile && normalizedMobile.length !== 10) {
      setMobileError('Mobile number must be a valid 10-digit number.');
      return;
    }

    const enteredPassword = password.trim();
    const enteredUsername = username.trim();
    try {
      const result = await createUserMutation.mutateAsync({
        name,
        email: normalizedEmail || undefined,
        username: enteredUsername || undefined,
        mobile: normalizedMobile || undefined,
        roleCode: selectedRoleCode,
        password: enteredPassword,
      });

      setShowModal(false);
      setName('');
      setEmail('');
      setUsername('');
      setMobile('');
      setPassword('');
      setSelectedRoleCode(RoleCode.VIEWER);
      setSelectedFlatPublicId('');
      // Show generated credentials so admin can share them with the new user
      // Priority: returned email > entered username > entered email
      setCreatedCredentials({
        loginId: result.email || enteredUsername || email.trim(),
        password: enteredPassword,
        name,
      });
      setShowCredentialsModal(true);
    } catch (error: any) {
      if (error?.response?.data) {
        const hasFieldError = applyApiFieldErrors(error.response.data.errors);
        if (!hasFieldError) {
          setFormError(error.response.data.message || AlertMessages.error.userCreationFailed);
        }
        // Do NOT show toast for form errors to avoid duplicate messages
      } else {
        setFormError(AlertMessages.error.userCreationFailed);
        showToast(AlertMessages.error.userCreationFailed, 'error');
      }
    }
  }

  /* =====================================================
     EDIT USER
  ===================================================== */

  async function handleEditUser() {
    setFormError(null);
    setNameError(null);
    setEmailError(null);
    setMobileError(null);
    if (!selectedUser) return;

    if (!name.trim()) {
      setNameError('Full name is required.');
      return;
    }

    if (!email.trim()) {
      setEmailError('Email is required for updating a user.');
      return;
    }

    const normalizedMobile = normalizeMobile(mobile || '');
    const normalizedEmail = normalizeEmail(email || '');

    if (normalizedEmail) {
      const hasDuplicateEmail = users.some(
        (u) => u.publicId !== selectedUser.publicId && normalizeEmail(u.email || '') === normalizedEmail
      );
      if (hasDuplicateEmail) {
        setEmailError('This email is already used by another user.');
        return;
      }
    }

    if (normalizedMobile) {
      const hasDuplicateMobile = users.some(
        (u) => u.publicId !== selectedUser.publicId && normalizeMobile(u.mobile || '') === normalizedMobile
      );
      if (hasDuplicateMobile) {
        setMobileError('This mobile number is already used by another user.');
        return;
      }
    }

    if (normalizedMobile && normalizedMobile.length !== 10) {
      setMobileError('Mobile number must be a valid 10-digit number.');
      return;
    }

    setIsUpdating(true);
    try {
      await usersApi.updateUser(selectedUser.publicId, {
        publicId: selectedUser.publicId,
        name,
        email: normalizedEmail,
        mobile: normalizedMobile || undefined,
        roleCode: selectedRoleCode,
      });

      showToast(AlertMessages.success.userUpdated, 'success');

      // Invalidate the users query to refetch
      queryClient.invalidateQueries({ queryKey: ['users'] });

      setShowModal(false);
      setIsEditing(false);
      setSelectedUser(null);
      setName('');
      setEmail('');
      setMobile('');
      setPassword('');
      setSelectedRoleCode(RoleCode.VIEWER);
      setSelectedFlatPublicId('');
    } catch (error: any) {
      if (error?.response?.data) {
        const hasFieldError = applyApiFieldErrors(error.response.data.errors);
        if (!hasFieldError) {
          setFormError(error.response.data.message || AlertMessages.error.userUpdateFailed);
        }
        // Do NOT show toast for form errors to avoid duplicate messages
      } else {
        setFormError(AlertMessages.error.userUpdateFailed);
        showToast(AlertMessages.error.userUpdateFailed, 'error');
      }
    } finally {
      setIsUpdating(false);
    }
  }

  /* =====================================================
     DELETE USER
  ===================================================== */

  async function handleDeleteUser() {
    if (!deleteTarget) return;

    setIsDeleting(true);
    try {
      await usersApi.deleteUser(deleteTarget.publicId);
      showToast(AlertMessages.success.userDeleted, 'success');

      // Invalidate the users query to refetch
      queryClient.invalidateQueries({ queryKey: ['users'] });

      setShowDeleteModal(false);
      setDeleteTarget(null);
    } catch (error: any) {
      if (error?.response?.data) {
        showErrorToast({
          ok: false,
          message: error.response.data.message || AlertMessages.error.userDeleteFailed,
          code: error.response.data.code,
          fieldErrors: error.response.data.errors?.reduce(
            (acc: any, err: any) => {
              acc[err.field] = err.messages;
              return acc;
            },
            {}
          ),
          traceId: error.response.data.traceId,
        });
      } else {
        showToast(AlertMessages.error.userDeleteFailed, 'error');
      }
    } finally {
      setIsDeleting(false);
    }
  }

  /* =====================================================
     SEARCH & FILTER
  ===================================================== */

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = searchQuery.trim().toLowerCase();
  const filteredUsers = useMemo(() => {
    const filtered = users.filter(u =>
      !debouncedSearch ||
      u.name.toLowerCase().includes(debouncedSearch) ||
      u.email.toLowerCase().includes(debouncedSearch) ||
      (u.mobile || '').toLowerCase().includes(debouncedSearch) ||
      u.roleDisplayName.toLowerCase().includes(debouncedSearch)
    );
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  }, [users, debouncedSearch]);

  /* =====================================================
     UI
  ===================================================== */

  if (isLoading) {
    return (
      <DashboardLayout title="Members">
        <div className="flex items-center justify-center py-20">
          <div className="text-center space-y-3">
            <div className="w-10 h-10 border-4 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin mx-auto" />
            <p className="text-sm text-slate-500 dark:text-slate-400">Loading members...</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (isError && !usersData) {
    return <DashboardLayout title="Members"><LoadFailed what="the members" onRetry={refetch} /></DashboardLayout>;
  }

  return (
    <DashboardLayout title="Members">
      <div>
        <div className="space-y-6">
          <PageHeader title="Members" description="People who can log in to this society's accounts" actions={isAdmin && <PlanButton onClick={() => setShowModal(true)}><Plus className="h-4 w-4" />Add member</PlanButton>} />

          <Totals items={[
            { label: 'Total members', value: String(users.length), icon: UsersIcon, note: 'Can open these accounts' },
            { label: 'Admins', value: String(users.filter((u) => /admin/i.test(u.roleDisplayName ?? '')).length), icon: ShieldCheck, note: 'Can add, edit and delete' },
            { label: 'Not logged in yet', value: String(users.filter((u) => !u.lastLogin).length), icon: Clock, note: users.every((u) => u.lastLogin) ? 'Everyone has logged in' : 'Remind them to log in' },
          ]} />

          <div className="card overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <h2 className="text-base font-semibold">All members</h2>
                <SearchBox placeholder="Search name, email or role" value={searchQuery} onChange={setSearchQuery} />
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th className="text-left">Name</th>
                    <th className="hidden sm:table-cell text-left">Phone</th>
                    <th className="hidden sm:table-cell text-left">Role</th>
                    <th className="text-left">Status</th>
                    <th className="hidden sm:table-cell text-left">Last login</th>
                    <th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((member) => (
                    <tr key={member.publicId}>
                      <td className="max-w-[9.5rem] sm:max-w-none"><PersonCell name={member.name} note={member.email} /><span className="mt-1 block text-sm sm:hidden">{member.roleDisplayName}</span></td>
                      <td className="hidden sm:table-cell whitespace-nowrap">{member.mobile || '—'}</td>
                      <td className="hidden sm:table-cell"><Badge variant={/admin/i.test(member.roleDisplayName ?? '') ? 'success' : /treasurer/i.test(member.roleDisplayName ?? '') ? 'info' : 'neutral'}>{member.roleDisplayName}</Badge></td>
                      <td>{!member.isActive ? <Badge variant="error">Not active</Badge> : member.lastLogin ? <Badge variant="success">Active</Badge> : <Badge variant="warning">Not logged in yet</Badge>}</td>
                      <td className="hidden sm:table-cell whitespace-nowrap">{member.lastLogin ? formatDate(member.lastLogin) : '—'}</td>
                      <td className="whitespace-nowrap text-right">
                        {isAdmin && (
                          <>
                            <PlanButton
                              variant="ghost"
                              size="sm"
                              aria-label={`Edit ${member.name}`}
                              onClick={() => {
                                setSelectedUser(member);
                                setName(member.name);
                                setEmail(member.email);
                                setMobile(member.mobile || '');
                                setSelectedRoleCode(ROLE_DISPLAY_TO_CODE[member.roleDisplayName] ?? RoleCode.VIEWER);
                                setIsEditing(true);
                                setShowModal(true);
                              }}
                            >
                              Edit
                            </PlanButton>
                            <PlanButton variant="ghost" size="sm" aria-label={`Delete ${member.name}`} onClick={() => { setDeleteTarget(member); setShowDeleteModal(true); }}>
                              <Trash className="h-4 w-4" />
                            </PlanButton>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && <tr><td colSpan={6} className="py-10 text-center">No member matches your search.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Add/Edit member Modal */}
        {isAdmin && (
          <Modal
            isOpen={showModal}
            onClose={() => {
              setShowModal(false);
              setIsEditing(false);
              setSelectedUser(null);
              setName('');
              setEmail(''); setUsername(''); setMobile('');
              setPassword('');
              setSelectedRoleCode(RoleCode.VIEWER);
              setSelectedFlatPublicId('');
              setFormError(null);
              setNameError(null);
              setPasswordError(null);
            }}
            title={isEditing ? 'Edit member' : 'Add member'}
          >
            <form id="member-form" onSubmit={(e) => { e.preventDefault(); isEditing ? handleEditUser() : createUser(); }}>
              <div className="space-y-4">
                {formError && (
                <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-[15px] text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{formError}</p>
                )}
                {!isEditing && (
                  <Select
                    label="Flat owner (optional)"
                    value={selectedFlatPublicId}
                    onChange={(e) => handleFlatSelection(e.target.value)}
                    options={flatOwnerOptions}
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Name"
                    value={name}
                    onChange={(e) => { setName(e.target.value); if (nameError) setNameError(null); }}
                    error={nameError ?? undefined}
                    readOnly={!isEditing && selectedFlatPublicId !== ''}
                  />

                  <Input
                    label="Email"
                    type="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(null); }}
                    error={emailError ?? undefined}
                    readOnly={!isEditing && selectedFlatPublicId !== ''}
                    placeholder={!isEditing ? 'user@example.com' : ''}
                  />

                  <Input
                    label="Phone (optional)"
                    type="tel"
                    value={mobile}
                    onChange={(e) => { setMobile(e.target.value); if (mobileError) setMobileError(null); }}
                    error={mobileError ?? undefined}
                    placeholder="10 digits"
                    readOnly={!isEditing && selectedFlatPublicId !== ''}
                  />

                  <Select
                    label="Role"
                    value={selectedRoleCode}
                    onChange={(e) => setSelectedRoleCode(e.target.value as RoleCode)}
                    options={ROLE_OPTIONS}
                  />
                </div>

                {!isEditing && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <Input
                          label="Username"
                          value={username}
                          onChange={(e) => setUsername(e.target.value.replace(/\s/g, ''))}
                          placeholder="For example: ravi101"
                        />
                        <p className="text-xs text-slate-400 leading-snug">
                          {username.trim()
                            ? <>Login: <span className="font-medium text-slate-600 dark:text-slate-300">{username.trim()}</span></>
                            : 'Needed only when there is no email.'}
                        </p>
                      </div>
                      <Input
                        label="Password"
                        type="text"
                        value={password}
                        onChange={(e) => { setPassword(e.target.value); if (passwordError) setPasswordError(null); }}
                        error={passwordError ?? undefined}
                        placeholder="They change it at first login"
                      />
                    </div>
                  </>
                )}
              </div>
            </form>
            <ModalFooter>
              <Button
                variant="ghost"
                onClick={() => {
                  setShowModal(false);
                  setIsEditing(false);
                  setSelectedUser(null);
                  setName('');
                  setEmail('');
                  setUsername('');
                  setMobile('');
                  setPassword('');
                  setSelectedRoleCode(RoleCode.VIEWER);
                  setFormError(null);
                  setNameError(null);
                  setEmailError(null);
                  setMobileError(null);
                  setPasswordError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="member-form"
                disabled={createUserMutation.isPending || isUpdating}
              >
                {isEditing
                  ? (isUpdating ? 'Saving...' : 'Save')
                  : (createUserMutation.isPending ? 'Saving...' : 'Save')
                }
              </Button>
            </ModalFooter>
          </Modal>
        )}

        {/* Delete Confirmation Modal */}
        {isAdmin && (
          <Modal
            isOpen={showDeleteModal}
            onClose={() => {
              setShowDeleteModal(false);
              setDeleteTarget(null);
            }}
            title="Delete member"
            size="sm"
          >
            <div className="space-y-4">
              {deleteTarget && (
                <>
                  <p className="text-sm text-foreground">
                    Are you sure you want to delete <strong>{deleteTarget.name}</strong>?
                  </p>

                  <p className="text-[15px]">They cannot log in any more. The payments and expenses they saved stay.</p>
                </>
              )}
            </div>

            <ModalFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteTarget(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={handleDeleteUser}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </Button>
            </ModalFooter>
          </Modal>
        )}

        {/* Created User Credentials Modal */}
        <Modal
          isOpen={showCredentialsModal}
          onClose={() => { setShowCredentialsModal(false); setCreatedCredentials(null); setCopiedField(null); }}
          title="Member added"
          size="sm"
        >
          <div className="space-y-4">
            {createdCredentials && (
              <>
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <KeyRound className="w-5 h-5 flex-shrink-0" />
                  <p className="text-sm font-medium">
                    Share this login with <span className="font-bold">{createdCredentials.name}</span>
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700">
                  {/* Login Email / Username */}
                  <div className="flex items-center justify-between px-4 py-3 gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-0.5">Login</p>
                      {createdCredentials.loginId ? (
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{createdCredentials.loginId}</p>
                      ) : (
                        <p className="text-xs text-amber-600 dark:text-amber-400 italic">No email or username</p>
                      )}
                    </div>
                    {createdCredentials.loginId && (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(createdCredentials.loginId);
                          setCopiedField('login');
                          setTimeout(() => setCopiedField(null), 2000);
                        }}
                        className="flex-shrink-0 p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                        title="Copy login"
                      >
                        {copiedField === 'login' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-slate-400" />}
                      </button>
                    )}
                  </div>

                  {/* Password */}
                  <div className="flex items-center justify-between px-4 py-3 gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mb-0.5">Password</p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono">{createdCredentials.password || <span className="text-slate-400 italic font-sans font-normal">Not set</span>}</p>
                    </div>
                    {createdCredentials.password && (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(createdCredentials.password);
                          setCopiedField('password');
                          setTimeout(() => setCopiedField(null), 2000);
                        }}
                        className="flex-shrink-0 p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                        title="Copy password"
                      >
                        {copiedField === 'password' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-slate-400" />}
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-md px-3 py-2">
                  They will be asked to change the password at first login.
                </p>
              </>
            )}
          </div>
          <ModalFooter>
            <Button onClick={() => { setShowCredentialsModal(false); setCreatedCredentials(null); setCopiedField(null); }}>
              Done
            </Button>
          </ModalFooter>
        </Modal>
      </div>
    </DashboardLayout>
  );
}
