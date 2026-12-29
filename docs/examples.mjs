export const examples={
  factorial:{name:"Factorial",source:`// Recursion: the next generation.
fn factorial(n) {
    if n <= 1 {
        return 1;
    }
    return n * factorial(n - 1);
}

let answer = factorial(5);
print "Result:";
print answer;
`},
  hello:{name:"Hello world",source:`// Every language starts somewhere.
print "Hello, world!";
print "Blood walked so Semen could swim.";
`},
  fibonacci:{name:"Fibonacci",source:`// Generations of numbers.
let a = 0;
let b = 1;
let i = 0;
while i < 10 {
    print a;
    let next = a + b;
    a = b;
    b = next;
    i = i + 1;
}
`},
  branching:{name:"Conditions and functions",source:`fn verdict(n) {
    if n % 2 == 0 {
        return "even";
    } else {
        return "odd";
    }
}

let i = 1;
while i <= 5 {
    print verdict(i);
    i = i + 1;
}
`},
  error:{name:"Error reporting",source:`// Reproduction steps appreciated.
let denominator = 0;
print 100 / denominator;
`}
};
