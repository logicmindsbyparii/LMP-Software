import { useApi } from './useApi';

export const useDirectory = () => useApi('/users/directory', { topics: ['users'], initial: [] });
export const useDepartments = () => useApi('/departments', { topics: ['departments', 'users'], initial: [] });
export const useProjectList = (enabled = true) => useApi('/projects', { topics: ['projects'], initial: [], enabled });

export const userOptions = (users = [], { department, code } = {}) =>
  users
    .filter((u) => u.role !== 'admin' && u.status !== 'terminated' && (!department || u.department?._id === department) && (!code || u.department?.code === code))
    .map((u) => ({ value: u._id, label: `${u.name}${u.department ? ` · ${u.department.name}` : ''}` }));
