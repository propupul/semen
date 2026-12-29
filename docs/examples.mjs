// Keep the review exercise and the editable playground example in sync.
export const reviewRules = ["is greater than", "is", "is at least"];
export function diskAlert(usage = 90, comparison = reviewRules[0]) {
  if (!reviewRules.includes(comparison) || !Number.isInteger(usage) || usage < 0 || usage > 100) {
    throw new RangeError("Choose a valid disk usage and comparison.");
  }
  return `let usage be ${usage}

if usage ${comparison} 90
    print "Disk space is running low"
otherwise
    print "Everything is fine"
end
`;
}

export const examples={
  review:{name:"Review AI code",source:diskAlert(),lesson:"The warning should start at 90%. Which branch runs when usage is exactly 90?",make:"Change the threshold to 75%. Test the values just below, at, and above it."},
  hello:{name:"First words",source:`// Your first time with Semen.
print "Hello, world!"
print "Blood walked so Semen could swim."
`,lesson:"Change the greeting to say something of your own, then run it.",make:"Write a program that prints three different messages."},
  variables:{name:"Remember a value",source:`let name be "Luis"
let number be 7
print "Hello, " plus name
print number times 6
`,lesson:"Replace Luis with your name and change the number. Can you predict the result?",make:"Make a program that calculates the cost of three identical items."},
  access:{name:"Make a decision",source:`let age be 18

if age is at least 18
    print "Access granted"
otherwise
    print "Access denied"
end
`,lesson:"Change the age from 18 to 17, then run it. What changes?",make:"Make a program that decides whether a room is too warm."},
  expenses:{name:"Work through a list",source:`let expenses be [10, 15, 7]
let total be 0

for each expense in expenses
    set total to total plus expense
end

print "Total:"
print total
`,lesson:"Add another expense to the list. Predict the new total before running it.",make:"Make a shopping list total with your own prices."},
  factorial:{name:"Factorial",source:`// Recursion: the next generation.
define factorial(n)
    if n is at most 1
        return 1
    end
    return n times factorial(n minus 1)
end

let answer be factorial(5)
print "Result:"
print answer
`,lesson:"Change factorial(5) to factorial(6)."},
  fibonacci:{name:"Fibonacci",source:`// Generations of numbers.
let a be 0
let b be 1
let i be 0
while i is less than 10
    print a
    let next be a plus b
    set a to b
    set b to next
    set i to i plus 1
end
`},
  branching:{name:"Conditions and functions",source:`define verdict(n)
    if n modulo 2 is 0
        return "even"
    otherwise
        return "odd"
    end
end

for each number in [1, 2, 3, 4, 5]
    print verdict(number)
end
`},
  inclusive:{name:"Check a boundary",source:`let usage be 90
if usage is greater than or equal to 90
    print "Warn"
otherwise
    print "OK"
end
`,lesson:"The warning must start at 90. Run the draft, choose Go to mistake and replace the highlighted words. Then test 89, 90 and 91."},
  typo:{name:"Fix a typo",source:`let age be 19
if age is greater then 18
    print "Welcome"
end
`,lesson:"Run this draft. Use the hint to fix one word and run it again. Can you make it print Welcome?"},
  error:{name:"Error reporting",source:`// Reproduction steps appreciated.
let denominator be 0
print 100 divided by denominator
`,lesson:"This program divides by zero. Try changing the denominator to 4."},
  classic:{name:"Classic 0.1 syntax",source:`// Existing programs still work.
fn factorial(n) {
    if n <= 1 {
        return 1;
    }
    return n * factorial(n - 1);
}
print factorial(5);
`}
};
