import { useState } from 'react';
import { KeyRound, Save, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg, TOKEN_KEY } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Avatar, Button, Card, CardHeader, Field, Input, KeyValue, PageHeader } from '../components/ui';
import FileUpload from '../components/FileUpload';
import { PushCard } from '../components/PushSettings';
import { DAYS, fmtDate, fmtHHMM } from '../lib/format';

/** Starts again when the saved profile changes, so the form never keeps old details. */
export default function Settings() {
  const { user } = useAuth();
  return <SettingsForm key={user.updatedAt} />;
}

function SettingsForm() {
  const { user, setUser } = useAuth();
  const [phone, setPhone] = useState(user.phone || '');
  const [avatar, setAvatar] = useState(user.avatar || '');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(null);

  const saveProfile = async () => {
    setBusy('profile');
    try {
      const r = await api.put('/users/me', { phone, avatar });
      setUser(r.data);
      toast.success('Profile saved');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  };
  const changePassword = async (e) => {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast.error('New passwords do not match');
    setBusy('pw');
    try {
      const { data } = await api.post('/auth/change-password', pw);
      if (data.token) localStorage.setItem(TOKEN_KEY, data.token); // other devices are signed out, this one stays in
      toast.success('Password changed');
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Profile and settings" subtitle="Keep your contact details and password up to date." />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader icon={UserRound} title="My profile" subtitle="Name, role and schedule are managed by your administrator" />
          <div className="space-y-5 px-5 pb-5">
            <div className="flex items-center gap-5 well p-4">
              <Avatar user={{ ...user, avatar }} size={84} className="ring-4 ring-surface" />
              <div className="space-y-1.5">
                <FileUpload compact multiple={false} accept="image/*" label="Change photo" value={[]} onChange={(f) => f[0] && setAvatar(f[0].url)} />
                {avatar && <button onClick={() => setAvatar('')} className="text-[12px] text-muted hover:text-red-600">Remove photo</button>}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
              <KeyValue label="Name">{user.name}</KeyValue>
              <KeyValue label="Employee ID">{user.employeeId}</KeyValue>
              <KeyValue label="Email">{user.email}</KeyValue>
              <KeyValue label="Department">{user.department?.name}</KeyValue>
              <KeyValue label="Designation">{user.designation}</KeyValue>
              <KeyValue label="Joined">{fmtDate(user.joiningDate)}</KeyValue>
              <KeyValue label="Office timing">{fmtHHMM(user.schedule?.start)} – {fmtHHMM(user.schedule?.end)}</KeyValue>
              <KeyValue label="Weekly off">{(user.weeklyOff || []).map((d) => DAYS[d]).join(', ')}</KeyValue>
            </dl>
            <Field label="Contact number"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
            <div className="flex justify-end"><Button icon={Save} loading={busy === 'profile'} onClick={saveProfile}>Save profile</Button></div>
          </div>
        </Card>
        <div className="space-y-6">
        <PushCard />
        <Card className="h-fit">
          <CardHeader icon={KeyRound} title="Change password" />
          <form onSubmit={changePassword} className="space-y-4 px-5 pb-5">
            <Field label="Current password"><Input type="password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} required autoComplete="current-password" /></Field>
            <Field label="New password" hint="At least 8 characters"><Input type="password" value={pw.newPassword} onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} required minLength={8} autoComplete="new-password" /></Field>
            <Field label="Confirm new password"><Input type="password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} required autoComplete="new-password" /></Field>
            <div className="flex justify-end"><Button type="submit" loading={busy === 'pw'}>Update password</Button></div>
          </form>
        </Card>
        </div>
      </div>
    </div>
  );
}
