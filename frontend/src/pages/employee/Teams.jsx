import { motion as Motion } from "framer-motion";
import React, { useState, useEffect } from "react";
import { Users, Crown, User, Shield, ArrowRight, UserCheck, Search, Layout, MoreHorizontal } from "lucide-react";

import ProjectLogsModal from "../../components/ProjectLogsModal";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const fetchJson = async (path, opts = {}) => {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const headers = { ...(opts.headers || {}) };
  if (token && !headers.Authorization && !headers.authorization) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...opts,
    headers,
  });
  if (!res.ok) {
    let text = await res.text();
    try { text = JSON.parse(text); } catch { text = String(text); }
    throw new Error(text?.message || res.statusText || "API error");
  }
  const t = await res.text();
  return t ? JSON.parse(t) : null;
};

const Teams = () => {
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);

  useEffect(() => {
    const fetchMyTeams = async () => {
      try {
        const data = await fetchJson("/employee/teams");
        setTeams(data || []);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    fetchMyTeams();
  }, []);

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary/10 border-t-primary"></div>
    </div>
  );

  return (
    <div className="animate-fadeIn max-w-7xl mx-auto space-y-12 pb-20">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shrink-0">
            <Users size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black text-primary tracking-tight">My Teams</h2>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {teams.length > 0 ? teams.map((team, i) => (
          <Motion.div
            key={team._id || i}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.1 }}
            className="bg-white rounded-2xl shadow-sm border border-border overflow-hidden flex flex-col group hover:border-primary/30 transition-all"
          >
            <div className="p-5 border-b border-border flex items-center justify-between bg-background/50">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-primary text-white rounded-xl shadow-sm shadow-primary/20"><Layout size={18} /></div>
                <h3 className="text-lg font-bold text-primary tracking-tight uppercase">{team.name}</h3>
              </div>
              <div className="p-1.5 bg-surface rounded-xl border border-border text-text-secondary/30"><MoreHorizontal size={14} /></div>
            </div>

            <div className="p-5 space-y-5">
              <div className="flex items-center gap-3 p-4 bg-primary/5 rounded-xl border border-primary/10">
                <div className="w-10 h-10 rounded-xl bg-white shadow-sm flex items-center justify-center text-primary"><Crown size={20} /></div>
                <div>
                  <div className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">Team Architect</div>
                  <div className="text-sm font-semibold text-text">{team.leader?.name || "System Managed"}</div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-[10px] font-bold text-text-secondary uppercase tracking-wider px-1">Collaborators</div>
                <div className="grid grid-cols-2 gap-2">
                  {team.members?.map((m, idx) => (
                    <div key={idx} className="flex items-center gap-2 p-2 bg-background/50 rounded-xl border border-border hover:bg-background hover:border-primary/20 transition-all cursor-default">
                      <div className="w-7 h-7 rounded-xl bg-white border border-border flex items-center justify-center text-[9px] font-bold text-text-secondary uppercase shadow-sm">{m.name?.slice(0, 2)}</div>
                      <div className="text-[11px] font-semibold text-text truncate">{m.name}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 bg-background/50 border-t border-border flex justify-between items-center px-5">
              <span className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">{team.members?.length || 0} active members</span>
              <button
                onClick={() => setSelectedProject({ _id: team._id || team.project?._id, name: team.name })}
                className="flex items-center gap-2 text-[10px] font-bold text-primary uppercase tracking-wider group-hover:gap-4 transition-all hover:text-blue-600"
              >
                Project Logs <ArrowRight size={11} />
              </button>
            </div>
          </Motion.div>
        )) : (
          <div className="col-span-full py-12 bg-background/50 rounded-2xl border border-dashed border-border flex flex-col items-center justify-center text-center">
            <div className="p-4 bg-white rounded-full shadow-sm mb-3 text-text-secondary/20"><Users size={32} /></div>
            <h4 className="text-lg font-bold text-text tracking-tight">No Active Alignments</h4>
            <p className="text-[11px] font-bold text-text-secondary/50 uppercase tracking-wider mt-1">Team assignments are managed by central operations</p>
          </div>
        )}
      </div>

      <ProjectLogsModal
        isOpen={!!selectedProject}
        onClose={() => setSelectedProject(null)}
        project={selectedProject}
      />
    </div>
  );
};

export default Teams;
