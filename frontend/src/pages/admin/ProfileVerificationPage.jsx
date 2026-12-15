import React, { useCallback, useState, useEffect, useRef } from "react";
import { clearCurrentDashboardFilter } from "../../utils/dashboardNavigation";
import { hrSystemRoleLabel } from "../../utils/hrSystemRoleLabel";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { toast } from "react-toastify";
import {
  CheckCircle,
  XCircle,
  Eye,
  User,
  FileText,
  Search,
  ChevronRight,
  ShieldCheck,
  Clock,
  ExternalLink,
  UserCircle,
  ArrowRight,
  Filter
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const formatJoinedDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
};

const ProfileVerificationPage = ({
  splitLeadershipRoles = false,
  initialStatus = "all",
  initialUserId = "",
  initialDocumentType = "",
}) => {
  const role = localStorage.getItem("role") || "admin";
  const prefix = role === "hr" ? "/hr" : "/admin";

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState(initialStatus);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectDocType, setRejectDocType] = useState("");
  const [rejectReasonText, setRejectReasonText] = useState("");
  const documentCardRefs = useRef({});

  const documentLabels = {
    passportPhoto: "Passport Size Photograph",
    tenthMarksheet: "10th Marksheet",
    twelthDiplomaMarksheet: "12th/Diploma Marksheet",
    graduationMarksheet: "Graduation Marksheet",
    bankPassbookPhoto: "Bank Passbook Photo",
    aadharFront: "Aadhar Card (Front)",
    aadharBack: "Aadhar Card (Back)",
    panCard: "Pan Card",
    cv: "Updated CV",
  };

  useEffect(() => {
    setFilterStatus(initialStatus || "all");
  }, [initialStatus]);

  useEffect(() => {
    if (!initialUserId) return;
    const user = users.find((item) => String(item._id) === String(initialUserId));
    if (user) setSelectedUser(user);
  }, [initialUserId, users]);

  useEffect(() => {
    if (initialDocumentType && selectedUser && documentCardRefs.current[initialDocumentType]) {
      documentCardRefs.current[initialDocumentType].scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [initialDocumentType, selectedUser]);

  const fetchUsers = useCallback(async () => {
    try {
      const token = localStorage.getItem("token");
      const requestOptions = { headers: { Authorization: `Bearer ${token}` } };
      const [response, leadershipUsers] = await Promise.all([
        fetch(`${API_BASE}${prefix}/verification/employees`, requestOptions),
        splitLeadershipRoles ? fetch(`${API_BASE}/hr/leaders`, requestOptions).then((res) => res.ok ? res.json() : []) : Promise.resolve([]),
      ]);
      const data = await response.json();
      if (response.ok) {
        const leadershipById = new Map((leadershipUsers || []).map((user) => [String(user._id), user]));
        setUsers((data || []).map((user) => {
          const leadershipUser = leadershipById.get(String(user._id));
          return leadershipUser ? { ...user, position: leadershipUser.position } : user;
        }));
      } else {
        toast.error(data.message || "Failed to fetch users");
      }
    } catch (error) {
      console.error("Fetch users error:", error);
      toast.error("Failed to fetch users");
    } finally {
      setLoading(false);
    }
  }, [prefix, splitLeadershipRoles]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const verifyDocument = async (userId, documentType, verified, rejectionReason = "") => {
    setVerifying(true);
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(
        `${API_BASE}${prefix}/verification/${userId}/document/${documentType}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ verified, rejectionReason }),
        }
      );
      const data = await response.json();
      if (response.ok) {
        toast.success(
          `Document ${verified ? "verified" : "unverified"} successfully`
        );
        setUsers((prev) =>
          prev.map((user) =>
            user._id === userId
              ? {
                  ...user,
                  documents: data.user.documents,
                  profileVerified: data.user.profileVerified,
                }
              : user
          )
        );
        if (selectedUser && selectedUser._id === userId) {
          setSelectedUser((prev) => ({
            ...prev,
            documents: data.user.documents,
            profileVerified: data.user.profileVerified,
          }));
        }
      } else {
        toast.error(data.message || "Failed to update verification");
      }
    } catch (error) {
      console.error("Verify document error:", error);
      toast.error(error.message || "Failed to update verification");
    } finally {
      setVerifying(false);
    }
  };

  const handleRejectClick = (docType) => {
    setRejectDocType(docType);
    setRejectReasonText("");
    setShowRejectModal(true);
  };

  const handleConfirmReject = async () => {
    if (!rejectReasonText.trim()) {
      toast.error("Please enter a reason for rejection");
      return;
    }
    setShowRejectModal(false);
    await verifyDocument(selectedUser._id, rejectDocType, false, rejectReasonText);
  };

  const getVerificationStatus = (doc) => {
    if (!doc || !doc.path) return "Not Uploaded";
    if (doc.verified) return "Verified";
    if (doc.rejectionReason) return "Rejected";
    return "Pending";
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case "Verified":
        return "bg-green-100 text-green-600 border-green-200";
      case "Pending":
        return "bg-amber-100 text-amber-600 border-amber-200";
      case "Rejected":
        return "bg-red-100 text-red-600 border-red-200";
      default:
        return "bg-gray-50 text-gray-900 border-gray-200";
    }
  };

  const filteredUsers = users.filter((user) => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (splitLeadershipRoles ? hrSystemRoleLabel(user) : user.role).toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      filterStatus === "all"
        ? true
        : filterStatus === "verified"
        ? user.profileVerified
        : filterStatus === "pending"
        ? !user.profileVerified
        : true;

    return matchesSearch && matchesStatus;
  });
  if (loading) {
    return (
      <div className="min-h-[420px] bg-background flex flex-col items-center justify-center">
        <div className="w-16 h-16 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
        <p className="mt-4 text-secondary font-bold tracking-widest animate-pulse uppercase text-xs">Accessing Encrypted Records...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen space-y-6 bg-background text-primary animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <ShieldCheck size={24} />
          </div>
          <div>
            <h2 className="text-3xl font-black tracking-tight text-primary sm:text-4xl">Identity Verification</h2>
            <p className="mt-1 text-sm font-medium text-secondary">Review uploaded profile documents and manage verification.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* User List Sidebar */}
        <div className="lg:col-span-4">
          <div className="flex h-[calc(100vh-250px)] min-h-[420px] max-h-[760px] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="space-y-4 border-b border-gray-200 p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-primary">People to Review</h3>
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{filteredUsers.length}</span>
              </div>
              <div className="relative group">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary group-focus-within:text-primary transition-colors" size={18} />
                <input
                  type="text"
                  placeholder="Filter personnel..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-11 pr-4 text-sm font-medium text-primary outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10"
                />
              </div>

              <div className="flex rounded-xl bg-gray-50 p-1">
                {["all", "pending", "verified"].map((status) => (
                  <button
                    key={status}
                    onClick={() => {
                      setFilterStatus(status);
                      if (status === "all") clearCurrentDashboardFilter();
                    }}
                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold capitalize transition-all ${
                      filterStatus === status
                        ? "bg-white text-primary shadow-sm"
                        : "text-secondary hover:text-primary"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 no-scrollbar">
              {filteredUsers.map((user) => (
                <Motion.div
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  key={user._id}
                  onClick={() => setSelectedUser(user)}
                  className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                    selectedUser?._id === user._id
                      ? "border-primary bg-primary text-white shadow-md shadow-primary/15"
                      : "border-gray-200 bg-white hover:border-primary/40 hover:bg-primary/[0.02]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl font-bold ${
                      selectedUser?._id === user._id ? "bg-white/20" : "bg-primary/10 text-primary"
                    }`}>
                      {user.name.charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="truncate text-sm font-bold">{user.name}</div>
                      <div className={`mt-0.5 truncate text-[11px] font-medium ${
                        selectedUser?._id === user._id ? "text-white" : "text-secondary"
                      }`}>
                        {splitLeadershipRoles ? hrSystemRoleLabel(user) : user.role}
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                      user.profileVerified
                        ? selectedUser?._id === user._id ? "bg-white/15 text-white" : "bg-green-50 text-green-700"
                        : selectedUser?._id === user._id ? "bg-white/15 text-white" : "bg-amber-50 text-amber-700"
                    }`}>
                      {user.profileVerified ? "Verified" : "Pending"}
                    </span>
                  </div>
                </Motion.div>
              ))}
              {filteredUsers.length === 0 && (
                <p className="rounded-xl bg-gray-50 px-4 py-8 text-center text-sm font-medium text-secondary">
                  No people match this search or filter.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Audit Details */}
        <div className="lg:col-span-8 max-h-[calc(100vh-250px)] overflow-y-auto no-scrollbar">
          <AnimatePresence mode="wait">
            {selectedUser ? (
              <Motion.div
                key={selectedUser._id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-5"
              >
                {/* Profile Banner */}
                <div className="flex flex-col items-center gap-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:flex-row sm:p-6">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-2xl font-black text-primary">
                    {selectedUser.name?.charAt(0) || "?"}
                  </div>
                  <div className="flex-1 text-center md:text-left">
                    <h3 className="mb-1 text-2xl font-bold tracking-tight text-primary">{selectedUser.name}</h3>
                    <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm font-medium text-secondary sm:justify-start">
                      <span className="flex items-center gap-1.5"><UserCircle size={15} /> {selectedUser.email}</span>
                      {formatJoinedDate(selectedUser.createdAt) && (
                        <span className="flex items-center gap-1.5"><Clock size={15} /> Joined {formatJoinedDate(selectedUser.createdAt)}</span>
                      )}
                    </div>
                  </div>
                  <div className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold ${
                    selectedUser.profileVerified 
                      ? "border-green-200 bg-green-50 text-green-700"
                      : "border-amber-200 bg-amber-50 text-amber-700"
                  }`}>
                    {selectedUser.profileVerified ? "Verified Profile" : "Verification Pending"}
                  </div>
                </div>

                {/* Document Grid */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {Object.entries(documentLabels).map(([field, label]) => {
                    const doc = selectedUser.documents?.[field];
                    const status = getVerificationStatus(doc);
                    return (
                      <div
                        key={field}
                        ref={(element) => {
                          documentCardRefs.current[field] = element;
                        }}
                        className={`group rounded-2xl border bg-white p-5 shadow-sm transition-all hover:border-primary ${
                          initialDocumentType === field ? "border-primary ring-2 ring-primary/20" : "border-gray-200"
                        }`}
                      >
                        <div className="mb-4 flex items-start justify-between gap-3">
                          <div className="space-y-2">
                            <h4 className="text-sm font-semibold text-primary">{label}</h4>
                            <div className={`inline-block rounded-full border px-2.5 py-1 text-[10px] font-semibold ${getStatusStyle(status)}`}>
                              {status}
                            </div>
                          </div>
                          {doc?.path && (
                            <a 
                              href={doc.path} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="rounded-lg bg-gray-50 p-2.5 text-secondary transition hover:bg-primary hover:text-white"
                              aria-label={`View ${label}`}
                              title={`View ${label}`}
                            >
                              <ExternalLink size={18} />
                            </a>
                          )}
                        </div>

                         {doc?.path ? (
                          <div className="space-y-3">
                            {status === "Rejected" && doc.rejectionReason && (
                              <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-xs text-red-600 font-semibold">
                                <strong>Reason:</strong> {doc.rejectionReason}
                              </div>
                            )}
                            <div className="flex gap-3">
                              <button
                                onClick={() => verifyDocument(selectedUser._id, field, true)}
                                disabled={verifying || doc.verified}
                                className="flex-1 py-3 bg-green-50 text-green-600 rounded-xl font-bold text-xs hover:bg-green-500 hover:text-white transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleRejectClick(field)}
                                disabled={verifying || status === "Rejected"}
                                className="flex-1 py-3 bg-red-50 text-red-500 rounded-xl font-bold text-xs hover:bg-red-500 hover:text-white transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 py-5 text-center text-xs font-medium text-secondary">
                            No document uploaded
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Supplementary Data */}
                {selectedUser.documents?.bankIFSC && (
                  <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                      <h3 className="mb-5 flex items-center gap-2 text-lg font-bold text-primary">
                      <FileText size={20} className="text-secondary" />
                      Financial & Civil Data
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                      <div>
                        <div className="text-[10px] font-black text-secondary uppercase tracking-widest mb-1">Bank Account</div>
                        <div className="font-bold text-primary">{selectedUser.documents.bankAccountNumber}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-black text-secondary uppercase tracking-widest mb-1">IFSC Routing</div>
                        <div className="font-bold text-primary">{selectedUser.documents.bankIFSC}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-black text-secondary uppercase tracking-widest mb-1">Civil Status</div>
                        <div className="font-bold text-primary">{selectedUser.isMarried ? "Married" : "Single"}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-black text-secondary uppercase tracking-widest mb-1">Union Anniversary</div>
                        <div className="font-bold text-primary">
                          {selectedUser.isMarried && selectedUser.marriageAnniversary ? new Date(selectedUser.marriageAnniversary).toLocaleDateString() : "—"}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </Motion.div>
            ) : (
              <div className="flex h-[calc(100vh-250px)] min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
                <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
                  <User size={32} className="text-primary/60" />
                </div>
                <h3 className="mb-2 text-xl font-bold tracking-tight text-primary">Select a person</h3>
                <p className="max-w-sm text-sm font-medium text-secondary">Choose someone from the list to review their uploaded profile documents.</p>
                <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-primary">
                  Select from the list <ArrowRight size={15} />
                </div>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <AnimatePresence>
        {showRejectModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-primary/30 backdrop-blur-md">
            <Motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 cursor-default"
              onClick={() => setShowRejectModal(false)}
            />
            <Motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="relative bg-white w-full max-w-md p-6 rounded-[2rem] shadow-2xl border border-gray-150 flex flex-col z-[120]"
            >
              <h3 className="text-xl font-black text-primary mb-2">Reject Document</h3>
              <p className="text-xs text-secondary mb-4 font-bold">
                Please specify the reason why you are rejecting the document: <span className="text-primary">{documentLabels[rejectDocType]}</span>.
              </p>
              <textarea
                value={rejectReasonText}
                onChange={(e) => setRejectReasonText(e.target.value)}
                placeholder="Type rejection reason here (e.g. blurry image, missing pages, wrong document)..."
                rows={4}
                className="w-full p-4 border border-gray-200 rounded-2xl text-sm font-medium focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all resize-none mb-6"
              />
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowRejectModal(false)}
                  className="px-5 py-3 bg-gray-50 text-secondary hover:bg-gray-100 rounded-xl font-bold text-xs transition-all border border-gray-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmReject}
                  className="px-5 py-3 bg-red-500 text-white hover:bg-red-600 rounded-xl font-bold text-xs transition-all shadow-md shadow-red-500/20"
                >
                  Reject Document
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ProfileVerificationPage;
