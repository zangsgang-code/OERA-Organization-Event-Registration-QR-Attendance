/* ==========================================================================
   courses.js — THE list of courses / programs (one place to edit it)

   Used by both sides:
     - the server:  require("../public/js/courses.js")   (sign-up checks,
                    course-exclusive events)
     - the browser: <script src="/js/courses.js">          (sign-up and profile
                    dropdowns, the "Exclusive to" picker when creating events)

   To add a course, add a [code, name] pair to a group below. The code is what
   is saved in the database, so don't rename a code that students already use.
   "Other" must stay: students who pick it type their course in a text box.
   ========================================================================== */

(function (root) {
  const GROUPS = [
    { name: "Computing", courses: [
      ["BSCS", "Computer Science"],
      ["BSIT", "Information Technology"],
      ["BSIS", "Information Systems"],
      ["BSEMC", "Entertainment and Multimedia Computing"],
      ["BLIS", "Library and Information Science"],
    ] },
    { name: "Engineering & Architecture", courses: [
      ["BSCE", "Civil Engineering"],
      ["BSCpE", "Computer Engineering"],
      ["BSEE", "Electrical Engineering"],
      ["BSECE", "Electronics Engineering"],
      ["BSME", "Mechanical Engineering"],
      ["BSIE", "Industrial Engineering"],
      ["BSArch", "Architecture"],
    ] },
    { name: "Business & Hospitality", courses: [
      ["BSA", "Accountancy"],
      ["BSBA", "Business Administration"],
      ["BSEntrep", "Entrepreneurship"],
      ["BSOA", "Office Administration"],
      ["BSHM", "Hospitality Management"],
      ["BSTM", "Tourism Management"],
    ] },
    { name: "Education", courses: [
      ["BEEd", "Elementary Education"],
      ["BSEd", "Secondary Education"],
      ["BPEd", "Physical Education"],
    ] },
    { name: "Health Sciences", courses: [
      ["BSN", "Nursing"],
      ["BSMT", "Medical Technology"],
      ["BSPharm", "Pharmacy"],
      ["BSPT", "Physical Therapy"],
    ] },
    { name: "Arts & Sciences", courses: [
      ["BSPsych", "Psychology"],
      ["BSBio", "Biology"],
      ["BSMath", "Mathematics"],
      ["ABComm", "Communication"],
      ["ABEng", "English Language"],
      ["ABPolSci", "Political Science"],
    ] },
    { name: "Criminal Justice", courses: [
      ["BSCrim", "Criminology"],
    ] },
    { name: "Other", courses: [
      ["Other", "Not on the list"],
    ] },
  ];

  const LIST = GROUPS.flatMap((g) => g.courses.map(([code, name]) => ({ code, name, group: g.name })));
  const CODES = LIST.map((c) => c.code);

  const Courses = {
    GROUPS,
    LIST,
    CODES,
    OTHER: "Other",
    // Full name of a code: "BSIT" -> "Information Technology"
    fullName(code) { const c = LIST.find((x) => x.code === code); return c ? c.name : ""; },
  };

  if (typeof module === "object" && module.exports) module.exports = Courses;
  else root.Courses = Courses;
})(this);
