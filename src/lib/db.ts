// File: src/lib/db.ts
// Purpose: The data-access functions, loaded on first use. The Firebase SDK is about half of all our
// JavaScript, and most visitors read a page without ever needing it. The code is in db-core.ts.

import type * as Core from "./db-core";

export type { PostPage, StaffMember, HealthCounts, Suspension } from "./db-core";
export { fetchPostsForSearch, searchPosts, slugify } from "./demand-search";

const core = () => import("./db-core");

export const ensureUserProfile: typeof Core.ensureUserProfile = async (...a) => (await core()).ensureUserProfile(...a);
export const getUserProfile: typeof Core.getUserProfile = async (...a) => (await core()).getUserProfile(...a);
export const requestVerifiedCreator: typeof Core.requestVerifiedCreator = async (...a) => (await core()).requestVerifiedCreator(...a);
export const isAdmin: typeof Core.isAdmin = async (...a) => (await core()).isAdmin(...a);
export const createDemandPost: typeof Core.createDemandPost = async (...a) => (await core()).createDemandPost(...a);
export const fetchDemandPosts: typeof Core.fetchDemandPosts = async (...a) => (await core()).fetchDemandPosts(...a);
export const fetchDemandPost: typeof Core.fetchDemandPost = async (...a) => (await core()).fetchDemandPost(...a);
export const fetchMyPosts: typeof Core.fetchMyPosts = async (...a) => (await core()).fetchMyPosts(...a);
export const toggleVote: typeof Core.toggleVote = async (...a) => (await core()).toggleVote(...a);
export const toggleFollow: typeof Core.toggleFollow = async (...a) => (await core()).toggleFollow(...a);
export const hasMembership: typeof Core.hasMembership = async (...a) => (await core()).hasMembership(...a);
export const fetchComments: typeof Core.fetchComments = async (...a) => (await core()).fetchComments(...a);
export const addComment: typeof Core.addComment = async (...a) => (await core()).addComment(...a);
export const fetchClaims: typeof Core.fetchClaims = async (...a) => (await core()).fetchClaims(...a);
export const addClaim: typeof Core.addClaim = async (...a) => (await core()).addClaim(...a);
export const fetchNotifications: typeof Core.fetchNotifications = async (...a) => (await core()).fetchNotifications(...a);
export const countUnreadNotifications: typeof Core.countUnreadNotifications = async (...a) => (await core()).countUnreadNotifications(...a);
export const markAllNotificationsRead: typeof Core.markAllNotificationsRead = async (...a) => (await core()).markAllNotificationsRead(...a);
export const lookupUsers: typeof Core.lookupUsers = async (...a) => (await core()).lookupUsers(...a);
export const reportContent: typeof Core.reportContent = async (...a) => (await core()).reportContent(...a);
export const fetchCategoryStats: typeof Core.fetchCategoryStats = async (...a) => (await core()).fetchCategoryStats(...a);
export const fetchOpenReports: typeof Core.fetchOpenReports = async (...a) => (await core()).fetchOpenReports(...a);
export const resolveReport: typeof Core.resolveReport = async (...a) => (await core()).resolveReport(...a);
export const removeDemandPost: typeof Core.removeDemandPost = async (...a) => (await core()).removeDemandPost(...a);
export const setVerifiedCreator: typeof Core.setVerifiedCreator = async (...a) => (await core()).setVerifiedCreator(...a);
export const fetchPendingCreatorRequests: typeof Core.fetchPendingCreatorRequests = async (...a) => (await core()).fetchPendingCreatorRequests(...a);
export const deleteOwnUserDoc: typeof Core.deleteOwnUserDoc = async (...a) => (await core()).deleteOwnUserDoc(...a);
export const isToolSaved: typeof Core.isToolSaved = async (...a) => (await core()).isToolSaved(...a);
export const toggleToolSave: typeof Core.toggleToolSave = async (...a) => (await core()).toggleToolSave(...a);
export const fetchToolSaveCount: typeof Core.fetchToolSaveCount = async (...a) => (await core()).fetchToolSaveCount(...a);
export const fetchSavedTools: typeof Core.fetchSavedTools = async (...a) => (await core()).fetchSavedTools(...a);
export const updateSavedToolNote: typeof Core.updateSavedToolNote = async (...a) => (await core()).updateSavedToolNote(...a);
export const fetchToolReviews: typeof Core.fetchToolReviews = async (...a) => (await core()).fetchToolReviews(...a);
export const upsertToolReview: typeof Core.upsertToolReview = async (...a) => (await core()).upsertToolReview(...a);
export const submitTool: typeof Core.submitTool = async (...a) => (await core()).submitTool(...a);
export const fetchPendingSubmissions: typeof Core.fetchPendingSubmissions = async (...a) => (await core()).fetchPendingSubmissions(...a);
export const approveSubmission: typeof Core.approveSubmission = async (...a) => (await core()).approveSubmission(...a);
export const rejectSubmission: typeof Core.rejectSubmission = async (...a) => (await core()).rejectSubmission(...a);
export const fetchMyReviews: typeof Core.fetchMyReviews = async (...a) => (await core()).fetchMyReviews(...a);
export const deleteMyPersonalData: typeof Core.deleteMyPersonalData = async (...a) => (await core()).deleteMyPersonalData(...a);
export const fetchStaffRole: typeof Core.fetchStaffRole = async (...a) => (await core()).fetchStaffRole(...a);
export const fetchTeam: typeof Core.fetchTeam = async (...a) => (await core()).fetchTeam(...a);
export const setStaffRole: typeof Core.setStaffRole = async (...a) => (await core()).setStaffRole(...a);
export const removeStaff: typeof Core.removeStaff = async (...a) => (await core()).removeStaff(...a);
export const fetchHealthCounts: typeof Core.fetchHealthCounts = async (...a) => (await core()).fetchHealthCounts(...a);
export const getSuspension: typeof Core.getSuspension = async (...a) => (await core()).getSuspension(...a);
export const suspendUser: typeof Core.suspendUser = async (...a) => (await core()).suspendUser(...a);
export const liftSuspension: typeof Core.liftSuspension = async (...a) => (await core()).liftSuspension(...a);
