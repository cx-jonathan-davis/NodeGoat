/// <reference types="Cypress" />

describe("/contributions behaviour", () => {
  "use strict";

  before(() => {
    cy.dbReset();
  });

  afterEach(() => {
    cy.visitPage("/logout");
  });

  it("Should redirect if the user has not logged in", () => {
    cy.visitPage("/contributions");
    cy.url().should("include", "login");
  });

  it("Should be accesible for a logged user", () => {
    cy.userSignIn();
    cy.visitPage("/contributions");
    cy.url().should("include", "contributions");
  });

  it("Should be a table with several inputs", () => {
    cy.userSignIn();
    cy.visitPage("/contributions");
    cy.get("table")
      .find("input")
      .should("have.length", 3);
  });

  it("Should input be modified", () => {
    const value = "12";
    cy.userSignIn();
    cy.visitPage("/contributions");
    cy.get("table")
      .find("input")
      .first()
      .clear()
      .type(value);

    cy.get("button[type='submit']")
      .click();

    cy.get("tbody > tr > td")
      .eq(1)
      .contains(`${value} %`);

    cy.get(".alert-success")
      .should("be.visible");

    cy.url().should("include", "contributions");
  });

  it("Should not evaluate code submitted as a contribution value", () => {
    cy.userSignIn();
    cy.visitPage("/contributions");
    cy.get("table")
      .find("input")
      .eq(1)
      .clear()
      .type("process.exit(1)");

    cy.get("button[type='submit']")
      .click();

    // Input is rejected as invalid instead of being executed
    cy.get(".alert-danger")
      .should("be.visible");
    cy.url().should("include", "contributions");
  });

  it("Should not treat expressions as arithmetic", () => {
    cy.userSignIn();
    cy.visitPage("/contributions");
    cy.get("table")
      .find("input")
      .eq(2)
      .clear()
      .type("1+1");

    cy.get("button[type='submit']")
      .click();

    // "1+1" is parsed as the integer 1, never evaluated to 2
    cy.get("tbody > tr > td")
      .eq(7)
      .contains("1 %");
  });
});
