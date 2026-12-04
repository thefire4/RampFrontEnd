# RAMP CORE OS user guide

This guide takes you from logging in to a fully reviewed project: you upload a tech pack, find what's missing, fill it in, link vendors, work out material costs and track each material until it arrives.

The screenshots use the sample tech pack *DW11038 Snowcrest Shirt Jacket*. Your projects will have different names and lines, but the screens work the same way.

**Contents**

1. [Log in](#1-log-in)
2. [The projects list](#2-the-projects-list)
3. [Upload a tech pack](#3-upload-a-tech-pack)
4. [The project page](#4-the-project-page)
5. [BOM completeness and missing items](#5-bom-completeness-and-missing-items)
6. [The BOM tab: colorways and categories](#6-the-bom-tab-colorways-and-categories)
7. [Row colors: each material's status](#7-row-colors-each-materials-status)
8. [Fill in a missing line](#8-fill-in-a-missing-line)
9. [Vendors](#9-vendors)
10. [Costs](#10-costs)
11. [Track a material until it arrives](#11-track-a-material-until-it-arrives)
12. [Tasks](#12-tasks)
13. [Files and the activity log](#13-files-and-the-activity-log)
14. [Other things you can do](#14-other-things-you-can-do)
15. [Checklist: a full upload and review](#15-checklist-a-full-upload-and-review)

---

## 1. Log in

Go to **https://ramp-front-end-xi.vercel.app** and sign in with your **username** (not your email) and password. If you don't have an account yet, ask an admin to add you. There is no public sign-up: only Martin and other admins can create accounts, on the **Users** page, so customer tech packs stay private to the Better Team USA team.

![The sign-in screen](images/login.png)

After you sign in you land on **Projects**. The menu on the left is on every page:

- **Projects**: every style, with how complete its BOM is.
- **Vendors**: suppliers and who to contact at each one.
- **Tasks & follow-ups**: open tasks from every project.
- **Activity log**: recent changes across all projects.
- **Shipments** and **Inventory** are marked *Planned*. They aren't built yet.
- **Users** shows only for admins.

Use **Change password** at the top right to set your own password. Use **Log out** when you're done.

## 2. The projects list

![The projects list with two projects](images/projects-list.png)

Each row is one project:

- **BOM complete** is the share of BOM lines that have every required field filled in.
- **Missing BOM items** is how many lines still need details.
- **Open tasks** is how many of those lines still have an open task.

Click a project's name to open it.

To find a project:

- Type in **Search**, or in the search box at the top of any page. It matches the project name, style #, PO and customer.
- Narrow the list with **Stage**, **Division** and **BOM status**.
- Archived projects are hidden. Tick **Show archived** to see them.

## 3. Upload a tech pack

Click **New project** on the projects list.

![The New project form with a tech pack chosen](images/new-project.png)

1. **Project name** is optional. If you leave it blank, the project is named after the first file.
2. Under **Files**, choose the tech pack or BOM spreadsheet. You can choose more than one file. **Put the tech pack or BOM first**: the project is created from it, and any other files are attached to the project.
   - Accepted: Excel (.xlsx, .xlsm), CSV or PDF, up to 25 MB each.
   - Each file shows **Ready** before you upload. Use **Remove** to take a file off the list.
3. Click **Create project**. A large tech pack with many images can take up to a minute.

When it's done, the project page opens. The app has read the project details, every BOM line in every colorway, and the sketches and images from the spreadsheet's tabs.

If the project was created but one of the extra files failed, the form says so and lets you **retry** that file. You can also add it later from the project's **Files** tab ([section 13](#13-files-and-the-activity-log)).

## 4. The project page

![The top of a project page](images/project-page.png)

The header shows:

- The project name, style #, stage, and how many lines are missing info. **View missing items** opens a list of just those lines.
- **Archive**, which hides the project from the list once it's finished.
- **Activity log**, every change made to this project.

**Details** shows what was read from the file: customer, season, date, size range, main fabric, designer, style #, PO #, weight, and the **Production PO** quantity once you've added it ([section 10](#10-costs)). "Details from …" links to the file the details came from. Use **Edit details** to correct anything.

**Sketches & images** shows each image found in the tech pack and which tab of the spreadsheet it came from. Click one to see it full size.

## 5. BOM completeness and missing items

A BOM line is **complete** when it has a material, supplier, supplier contact, placement, size / width, unit and yield. Further down the page, the completeness panel counts complete lines across every colorway:

![BOM completeness: 12 complete, 14 missing info, 26 total lines](images/completeness.png)

**View missing items** at the top of the page lists only the lines that still need something. The **Missing** column says exactly which fields:

![The missing items list](images/missing-items.png)

Click a part's name to see all of its fields. To fill a line in, use its **Edit** button on the BOM tab ([section 8](#8-fill-in-a-missing-line)).

## 6. The BOM tab: colorways and categories

Below the completeness panel are three tabs: **BOM**, **Files** and **Tasks**. The BOM tab shows one colorway at a time.

![Colorway buttons, status filter, cost panel and category buttons](images/bom-toolbar.png)

- **Colorway buttons** (here *BLACK* and *DARK OLIVE*) switch between colorways. The number is how many lines each one has.
- **Filter by status** shows only lines with one row color ([section 7](#7-row-colors-each-materials-status)).
- **Show only open lines** hides the lines that are already complete.
- **Material cost** shows the colorway's total cost ([section 10](#10-costs)).
- **Category buttons** (All, Fabrics, Zippers, Trims, Packaging, Uncategorized) filter the table to one category. The number is how many lines are in it.

The table groups lines by category. Here only **Packaging** is selected:

![The BOM table showing only Packaging lines](images/categories.png)

A line with no category shows under **Uncategorized**. To set or change a line's category, use the **Category** dropdown in its Edit form ([section 8](#8-fill-in-a-missing-line)).

Above the table:

- **Lines covered** and **Missing info** count the selected colorway's lines.
- **Needs attention** lists every line that's missing something, with what's missing and the supplier contact to follow up with. Each line has its own **Edit** button.

## 7. Row colors: each material's status

Each BOM row is colored by the material's status. The legend above the table explains each color and counts how many lines have it. The status is also written under the line's description, so you don't have to rely on color.

![The row color legend and the first BOM lines](images/row-colors.png)

| Status | Color | What it means | How a line gets it |
| --- | --- | --- | --- |
| **Incomplete** | Red row | Required info is missing | Any required field is blank. A **Missing *n*** tag shows how many. |
| **BTU Sourcing** | White row, grey label | Complete, and BTU is sourcing it | Every required field is filled in |
| **Awaiting customer** | Light gray row | Complete, and the customer is supplying it | **Responsible party** is set to *Customer* |
| **In Transit** | Yellow row | It has shipped | A **Tracking number** is entered (shown under the line) |
| **Received** | Green row | It's at the warehouse | Someone clicked **Mark received** (the date is shown under the line) |

Incomplete always wins: a line with a tracking number still shows red until its required fields are filled in.

Inside the table:

- A **Missing** cell, shaded red, marks each blank required field.
- Under a line's description, the file name shows where its values were read from. A value you typed yourself says **Entered by hand**.

## 8. Fill in a missing line

Click **Edit** on the line, either in its row or in the Needs attention list. The line opens as a form, with the fields it's missing highlighted:

![The Edit form for Fabric 1, with Yield, Unit and Size / width highlighted](images/edit-line.png)

Fill in the highlighted fields and click **Save**. The line updates straight away:

- If nothing required is missing any more, the line turns **BTU Sourcing**.
- The completeness numbers and the project's progress go up.
- The line's task closes by itself ([section 12](#12-tasks)).

The same form is where you set the **Category**, **Vendor**, cost fields, **Responsible party** (*Customer* or *BTU*), **Required arrival at BTU**, **Sourcing status**, **Approvals needed** and **Tracking number**. **Cancel** closes the form without saving.

### Add a line the upload missed

If a material isn't in the BOM at all, for example because the tech pack listed it somewhere the upload couldn't read, click **Add line** above the BOM. It's added to the colorway you're viewing. Only a **Description** is needed to save it; anything you leave blank is flagged as missing, like any other line.

## 9. Vendors

A vendor is a supplier you work with, saved once with the person to contact. You can then link it to any BOM line in any project.

### Add a vendor

Open **Vendors** in the menu and click **Add vendor**. Only **Vendor name** is required. Add a contact person, email, phone and notes if you have them. Then click **Add vendor**.

![The Add vendor form](images/add-vendor.png)

The list shows every vendor. A red tag points out missing contact details, such as *No contact person, phone*. Click **Edit** to update a vendor.

![The vendors list](images/vendors.png)

### Link a vendor to a BOM line

In the line's Edit form, choose the vendor from the **Vendor** dropdown next to Supplier, then click **Save**.

![The Edit form with a vendor chosen and the cost fields filled in](images/edit-line-vendor-cost.png)

The vendor's name, contact person, email and phone now show in the line's Supplier cell, and in Needs attention if the line is still missing info. The Supplier text read from the spreadsheet stays as it was.

### See everything a vendor supplies

Click a vendor's name to open its page. It shows the contact details and every BOM line linked to the vendor, across all projects.

![A vendor's page, listing its BOM lines](images/vendor-detail.png)

## 10. Costs

The app works out how much of each material you need and what it costs:

> **Total required** = yield per garment × PO quantity
> **Total cost** = total required × cost per unit
>
> For example, 1.6 yd per jacket × 500 jackets = 800 yd, and 800 yd × $14.50 = $11,600.

### 1. Add the production PO quantity

Click **Edit details** on the project and enter **Production PO quantity (garments)**, a whole number. Then click **Save**.

![The project details form with Production PO quantity set to 500](images/po-quantity.png)

### 2. Add a yield and cost to each line

In each line's Edit form (see the screenshot in [section 9](#9-vendors)):

- **Yield per garment** is how much of the material one garment uses, in the line's unit.
- **Cost per unit ($)** is the price per unit, in US dollars.
- **PO quantity for this line (optional)**: fill it in only if this material is ordered for a different number of garments than the project's PO. Leave it blank to use the project's quantity.

**Yield** and **Unit** are the values read from the spreadsheet, and they count towards completeness. **Yield per garment** is the number the cost uses.

### 3. Read the totals

**Material cost** above the table adds up the selected colorway. It also says how many lines still need a yield per garment, cost per unit or PO quantity before they can be counted:

![Material cost: $14,540.00 for 500 garments, 10 of 13 lines priced](images/cost-summary.png)

The **Cost / unit**, **Total required** and **Total cost** columns are towards the right of the table, so scroll the table sideways to see them. Under each Total required, the small line shows the numbers it was worked out from, such as *1.6 yd × 500*. A dash means the line is still missing one of the numbers. Point at it to see which.

![The cost columns for the first BOM lines](images/cost-columns.png)

When you change the project's PO quantity, every line that uses it updates straight away.

## 11. Track a material until it arrives

Use the line's Edit form as the material moves:

1. **Customer supplying it?** Set **Responsible party** to *Customer*. The row shows **Awaiting customer**.
2. **Shipped?** Enter the **Tracking number** and click **Save**. The row turns yellow (**In Transit**) and shows the tracking number.
3. **Arrived?** Click **Mark received**. It saves anything else you typed in the form too. The row turns green (**Received**) with today's date.

![The Edit form for Polybag, with the Mark received button](images/mark-received.png)

If you marked a line received by mistake, open its Edit form again and click **Mark not received**.

The **Sourcing status** (awaiting, delayed, in stock), **Required arrival at BTU** and **Approvals needed** fields in the same form record where sourcing stands. A line still not in stock after its required arrival date gets a red **Late** tag in the table.

## 12. Tasks

Every BOM line that's missing info gets a **task** when the file is uploaded. The task says what's missing. You give it an owner and a due date. When the line is filled in, its task closes by itself.

### On a project

Open the project's **Tasks** tab:

![A project's Tasks tab](images/project-tasks.png)

- **Owner**: choose who's following it up. *(me)* marks you.
- **Status**: Open, In progress or Done.
- **Due date**: pick a date. It saves when you leave the field.
- The buttons at the top right filter by status.

### Across every project

**Tasks & follow-ups** in the menu lists the open tasks from every project. Click a project name to go to it.

- **Mine only** shows just the tasks you own.
- **Overdue only** shows tasks past their due date.

![The Tasks & follow-ups page](images/all-tasks.png)

## 13. Files and the activity log

### Files

The project's **Files** tab lists the uploaded files and the images taken from them. Click a file to open or download it. Use **Upload files** to add more, such as a later revision or a PDF spec. Admins can delete files.

![The Files tab](images/files.png)

### Activity log

**Activity log** at the top of a project shows every change: who made it, when, which line, and the old and new values. Filter by **User** or **Field** to find a particular change. **Activity log** in the menu shows recent changes across all projects.

![A project's activity log](images/activity-log.png)

## 14. Other things you can do

- **Archive** a finished project from its page. It disappears from the projects list until you tick **Show archived**. Open it and click **Restore** to bring it back.
- **Delete project** (admins only) removes the project and its files for good, after you confirm.
- **Users** (admins only): add employees with a temporary password and choose their role. They should change the password after their first sign-in.
- If you see *Your session has ended*, sign in again. Anything you hadn't saved needs to be entered again.

## 15. Checklist: a full upload and review

1. Sign in with your username.
2. **Projects → New project**. Choose the tech pack first, then **Create project**.
3. Check the **Details**, and fix anything with **Edit details**.
4. Look at **BOM completeness**, and open **View missing items** to see what's missing.
5. On the **BOM** tab, go through each colorway. For each red line, click **Edit**, fill in the highlighted fields, set the **Category**, and **Save**.
6. Add any new suppliers on **Vendors**, then pick them in each line's **Vendor** dropdown.
7. Enter the **Production PO quantity** in Edit details, then **Yield per garment** and **Cost per unit** on each line. Check **Material cost** says every line is priced.
8. On the **Tasks** tab, give each remaining task an owner and a due date.
9. As materials ship and arrive, add **Tracking numbers** and click **Mark received**.
10. When every line is green and the project is done, **Archive** it.
