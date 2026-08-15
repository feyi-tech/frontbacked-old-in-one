
// Function to customize the website name and others
const siteName = "Zendcargo"
const siteNameClass = "sitename-replacement"

const siteEmail = "info@zendcargo.com"
const siteEmailClass = "siteemail-replacement"

function init() {
  // Set the head title
  document.title = `${siteName} - ` + document.title

  // Replace the site name
  const nameEl = document.querySelectorAll(`.${siteNameClass}`)
  nameEl.forEach(el => {
    el.textContent = siteName
  })

  // Replace the site email
  const emailEl = document.querySelectorAll(`.${siteEmailClass}`)
  emailEl.forEach(el => {
    el.textContent = siteEmail
  })
}

document.addEventListener("DOMContentLoaded", init)