"use client"

import React, { useState } from 'react';
import { toast } from "sonner";
import { Edit2, Trash2, Plus } from 'lucide-react';

import { createUserDB, deleteUserDB, updateUserDB } from "@/lib/db";
import type { UserProfile } from "@/lib/types";

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/[\s_]+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.substring(0, 2).toUpperCase();
};

interface TeamManagementTabProps {
  currentUser: UserProfile;
  users: UserProfile[];
  setUsers: React.Dispatch<React.SetStateAction<UserProfile[]>>;
}

export function TeamManagementTab({ currentUser, users, setUsers }: TeamManagementTabProps) {
  // Team Management CRUD States
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', password: '', role: '' });
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserForm, setEditUserForm] = useState({ role: '', password: '' });
  const [teamSearch, setTeamSearch] = useState("");
  const [teamRoleFilter, setTeamRoleFilter] = useState("All");

  // User Management Accounts CRUD handlers
  const handleCreateUser = async () => {
    if (!newUser.username || !newUser.password || !newUser.role) return toast.warning("All fields required.");

    if (newUser.password.trim().length < 6) {
      return toast.error("Password must be at least 6 characters long for security.");
    }

    const isGekkoH = currentUser.username.toLowerCase() === 'gekkoh';
    const isTargetAdmin = newUser.role.toLowerCase() === 'admin' || newUser.role === 'Admin';

    if (isTargetAdmin && !isGekkoH) {
      return toast.error("Only GekkoH can create Admin accounts.");
    }

    const finalRole = isTargetAdmin ? 'Admin' : newUser.role;
    const newId = `dev_${Date.now()}`;
    const userObj = {
      id: newId,
      username: newUser.username,
      password: newUser.password,
      role: finalRole,
      adminNotes: isTargetAdmin ? `Created by ${currentUser.username}` : ''
    };

    toast.loading("Creating user account...");
    const savedUser = await createUserDB(userObj);
    toast.dismiss();
    if (savedUser) {
      setIsAddingUser(false);
      setNewUser({ username: '', password: '', role: '' });
      toast.success(`${userObj.username} added successfully!`);
      // Fallback: manually update users state in case realtime sync/replication is delayed or off
      setUsers(prev => prev.some(u => u.id === savedUser.id) ? prev : [...prev, savedUser]);
    } else {
      toast.error("Failed to create user account. Username may already exist.");
    }
  };

  const handleDeleteUser = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete ${name}? All their tasks will be deleted too.`)) return;
    toast.loading("Deleting developer...");
    await deleteUserDB(id);
    toast.dismiss();
    toast.success(`${name} has been removed.`);
    // Fallback: manually update users state in case realtime sync/replication is delayed or off
    setUsers(prev => prev.filter(u => u.id !== id));
  };

  const saveUserEdits = async (id: string) => {
    if (!editUserForm.role) return toast.warning("Role cannot be empty.");
    if (editUserForm.password && editUserForm.password.trim().length < 6) {
      return toast.error("Password must be at least 6 characters long for security.");
    }

    const isGekkoH = currentUser.username.toLowerCase() === 'gekkoh';
    const isTargetAdmin = editUserForm.role.toLowerCase() === 'admin' || editUserForm.role === 'Admin';

    if (isTargetAdmin && !isGekkoH) {
      return toast.error("Only GekkoH can grant the Admin role.");
    }

    const finalRole = isTargetAdmin ? 'Admin' : editUserForm.role;
    const payload = {
      role: finalRole,
      // Password is only overwritten when the admin explicitly types a new one
      ...(editUserForm.password ? { password: editUserForm.password.trim() } : {}),
      ...(isTargetAdmin ? { adminNotes: `Promoted to Admin by ${currentUser.username}` } : {})
    };

    toast.loading("Saving changes...");
    await updateUserDB(id, payload);
    setEditingUserId(null);
    toast.dismiss();
    toast.success("User updated successfully.");
    // Fallback: manually update users state in case realtime sync/replication is delayed or off
    setUsers(prev => prev.map(u => u.id === id ? { ...u, ...payload } : u));
  };

  const isGekkoH = currentUser.username.toLowerCase() === 'gekkoh';
  const visibleUsers = users.filter(u => u.id !== currentUser.id && (isGekkoH || u.role !== 'Admin'));

  return (
    <div className="space-y-6 select-none">
      <div className="flex justify-between items-center border-b border-border pb-4">
        <div>
          <h2 className="text-xl font-bold text-foreground tracking-tight">Team Management</h2>
          <p className="text-xs text-muted-foreground mt-1">Add, edit, or remove staff accounts from your project.</p>
        </div>
        <button
          onClick={() => setIsAddingUser(!isAddingUser)}
          className="bg-foreground hover:bg-foreground/90 text-black rounded-md px-4 py-2 font-bold text-xs transition-all duration-200 flex items-center gap-1 shadow-md "
        >
          {isAddingUser ? 'Cancel' : <><Plus className="w-3.5 h-3.5" /> Add Account</>}
        </button>
      </div>


        {isAddingUser && (
          <div className="overflow-hidden">
            <div className="p-5 bg-card border border-border rounded-md space-y-4 mb-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Username</label>
                  <input
                    value={newUser.username}
                    onChange={e => setNewUser({...newUser, username: e.target.value})}
                    placeholder="Username"
                    className="w-full bg-background border border-border text-foreground rounded text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Password</label>
                  <input
                    value={newUser.password}
                    onChange={e => setNewUser({...newUser, password: e.target.value})}
                    placeholder="Secure password"
                    type="password"
                    className="w-full bg-background border border-border text-foreground rounded text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Role / Title (e.g. Scripter, Tester)</label>
                  <input
                    value={newUser.role}
                    onChange={e => setNewUser({...newUser, role: e.target.value})}
                    placeholder="Scripter, Builder, Tester"
                    className="w-full bg-background border border-border text-foreground rounded text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              </div>
              <div className="pt-3 border-t border-border/50 flex justify-end">
                <button onClick={handleCreateUser} className="bg-green-500 hover:bg-green-500/85 text-black font-bold rounded px-5 py-2 text-xs transition-all duration-200 shadow-[#7a9e7e]/15">Create Account</button>
              </div>
            </div>
          </div>
        )}


      {/* Search and Role Selectors */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-card/30 p-3.5 border border-border rounded-md">
        <div className="flex bg-accent/30 p-1 border border-border rounded-md w-full sm:w-auto">
          {['All', 'Developer', 'Tester'].map(role => (
            <button
              key={role}
              type="button"
              onClick={() => setTeamRoleFilter(role)}
              className={`px-3 py-1 rounded text-xs font-bold transition-all ${
                teamRoleFilter === role
                  ? 'bg-card text-foreground border border-border shadow-sm'
                  : 'text-muted-foreground hover:text-foreground/80'
              }`}
            >
              {role === 'All' ? 'All Roles' : role + 's'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-60">
          <input
            value={teamSearch}
            onChange={e => setTeamSearch(e.target.value)}
            placeholder="Search accounts..."
            className="w-full bg-card border border-border text-foreground rounded text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
      </div>

      {/* Users Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {(() => {
          const filtered = visibleUsers.filter(u => {
            const matchSearch = !teamSearch || u.username.toLowerCase().includes(teamSearch.toLowerCase()) || u.role.toLowerCase().includes(teamSearch.toLowerCase());
            if (teamRoleFilter === 'Developer' && u.role.toLowerCase().includes('tester')) return false;
            if (teamRoleFilter === 'Tester' && !u.role.toLowerCase().includes('tester')) return false;
            return matchSearch;
          });

          if (filtered.length === 0) {
            return <div className="col-span-full text-center py-8 text-muted-foreground text-xs italic">No team members found.</div>;
          }

          return filtered.map(user => {
            const isEditing = editingUserId === user.id;
            return (
              <div key={user.id} className="bg-card border border-border rounded-md p-4 flex flex-col justify-between shadow-sm relative">
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label className="text-[9px] uppercase text-muted-foreground font-bold tracking-wider">Role Title</label>
                      <input
                        value={editUserForm.role}
                        onChange={e => setEditUserForm({ ...editUserForm, role: e.target.value })}
                        className="w-full bg-background border border-border rounded text-xs p-1.5 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] uppercase text-muted-foreground font-bold tracking-wider">New Password</label>
                      <input
                        value={editUserForm.password}
                        onChange={e => setEditUserForm({ ...editUserForm, password: e.target.value })}
                        type="password"
                        placeholder="Leave blank to keep current"
                        autoComplete="new-password"
                        className="w-full bg-background border border-border rounded text-xs p-1.5 focus:outline-none placeholder:text-muted-foreground/40"
                      />
                    </div>
                    <div className="flex gap-1.5 justify-end pt-1">
                      <button onClick={() => setEditingUserId(null)} className="text-[10px] font-bold text-muted-foreground px-2.5 py-1.5 hover:bg-muted rounded-md transition-all duration-200">Cancel</button>
                      <button onClick={() => saveUserEdits(user.id)} className="text-[10px] font-bold bg-foreground hover:bg-foreground/90 text-black px-2.5 py-1.5 rounded-md transition-all duration-200 shadow-sm">Save</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-accent border border-border flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                        {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" /> : getInitials(user.username)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-foreground truncate">{user.username}</p>
                        <p className="text-xs text-muted-foreground capitalize truncate">{user.role}</p>
                      </div>
                    </div>

                    {user.adminNotes && (
                      <p className="text-[10px] text-muted-foreground italic mt-2 border-t border-border/50 pt-2">"{user.adminNotes}"</p>
                    )}

                    <div className="flex justify-end gap-1.5 mt-4 pt-2 border-t border-border/40">
                      <button
                        onClick={() => {
                          setEditingUserId(user.id);
                          setEditUserForm({ role: user.role, password: '' });
                        }}
                        className="p-2 text-muted-foreground hover:text-foreground rounded hover:bg-muted"
                        title="Edit user profile"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteUser(user.id, user.username)}
                        className="p-2 text-muted-foreground hover:text-red-400 rounded hover:bg-red-400/10"
                        title="Delete user"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          });
        })()}
      </div>
    </div>
  );
}
